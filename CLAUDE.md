# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A private multiplayer card-game site: four-player Belot with Ruse or classic scoring rules (the main game, with optional bots) and a separate Texas Hold'em poker table. The backend is ASP.NET Core (.NET 10) with SignalR. The frontend is React 19 + TypeScript + Vite 8 + Tailwind 4. All UI text is Bulgarian.

## Commands

Backend (from the repository root):

```sh
dotnet run --project backend/BelotRuse.Api --launch-profile http    # API + hubs on http://localhost:5081
dotnet test BelotRuse.slnx                                          # all NUnit tests
dotnet test backend/BelotRuse.Tests --filter "FullyQualifiedName~RoomTrickTests"   # one class
dotnet test backend/BelotRuse.Tests --filter "Name=CuttingHidesEveryHandAndAppliesTheChosenDeckRotation"
```

If the API is already running via `dotnet run`, its DLLs are locked and `dotnet test` cannot rebuild. Stop the API, or build tests to a separate folder with `-p:OutDir=<temp dir>/`.

Frontend (from `frontend/`):

```sh
npm ci
npm run dev        # Vite; proxies /hubs to http://localhost:5081
npm run lint
npm test           # node --test over tests/*.test.mjs (Node 22.17+ or 24)
node --experimental-strip-types --test tests/dealing.test.mjs   # one file
npm run build      # tsc -b && vite build
```

`VITE_API_URL` overrides the backend URL at build time and bypasses the Vite proxy. A local, git-ignored `frontend/.env.development` may set it, for example to `https://localhost:7157`. In that case, run the API with `--launch-profile https`. The API's dev CORS list (`appsettings.Development.json`) allows `http://localhost:5173`.

Packaged app and smoke tests (CI runs all of these against the Docker image):

```sh
docker build -t belotruse .
docker run --rm -p 127.0.0.1:8080:8080 belotruse     # GET /health for readiness
cd frontend && node scripts/smoke.mjs                # also poker-smoke.mjs, belote-bots-smoke.mjs; SMOKE_BASE_URL overrides the target
```

CI (`.github/workflows/verify.yml`) runs lint, frontend tests, build, `dotnet test`, the Docker build, and the three smoke scripts. Production is a single Render Free service (`render.yaml`, `docs/deployment.md`) with manual deploys.

## Architecture

### Server holds all state; clients pull snapshots

- `BelotRuse.Game` is a pure engine with no web dependencies. `GameState` has `internal` setters that only engine services mutate. Its services are `DealService` (cutting/dealing), `BiddingService`, `TrickService`, `AnnouncementService`, and `ScoringService` → `IScoringRules`/`RuseScoringRules`. Legal plays come from `Rules/PlayRules`. The "drop cards" auto-finish is `DropCardsService` plus `DropProofSolver`, which proves that the current player wins every remaining trick. `InternalsVisibleTo("BelotRuse.Tests")` exposes internals to the tests.
- `BelotRuse.Api/Rooms/RoomManager.cs` is the hub of the app. It is a singleton that keeps every room in memory: players, `GameState`, scoreboards, deadlines, and per-room version numbers. One `Lock` guards all of it. It validates every action, builds each player's **private** snapshot (own hand plus `LegalActionsSnapshot`), and handles reconnect tokens, abandoned-room expiry, and bots. Restarting the process deletes every room.
- `Hubs/BelotHub.cs` stays thin. It calls `RoomManager` and then broadcasts. Most state changes increment the room version and broadcast `RoomChanged {roomCode, version}`. Clients then call `SyncRoom` to fetch a full `RoomSyncSnapshot`. Do not push game state in events. Transient effects (bids, declarations, reactions) go out separately as `PlayerCalled` callouts.
- `ActionTimerService` ticks every 250 ms and calls `RoomManager.ProcessExpiredActions()`. That method handles turn timeouts (random cut, pass, or first legal card) **and** bot moves. Bots are `RoomPlayer`s with `IsBot`. `BeloteBot` decides only from a `BotObservation`: its own hand plus public table information. Keep it that way so bots never see hidden cards.
- Timing is configurable: `ActionTiming:CutSeconds`/`TurnSeconds` and `RoomLifecycle:AbandonedMinutes`/`MaxRooms`. `HubTrafficFilter` rate-limits hub calls per connection.
- Poker is separate: `Poker/PokerHub.cs` → `PokerRooms` (its own lock and its own timer service) → `BelotRuse.Game/Poker/PokerGame.cs`. It shares nothing with the Belot room code except `RoomLifecycleOptions`. Blinds double per knocked-out player, and every 3 minutes once heads-up (`PokerRooms.StartHand`). The host picks a `PokerVariant` in the lobby (`SetVariant`): `Holdem` posts blinds, `Ante` has everyone pay the same dead-money ante and opens preflop unbet. Both keep the stake in `SmallBlind` (the ante in Ante; `BigBlind` = 2× is the minimum bet), so the doubling, cap and bet chips are shared. The UI says "Ante" only on the lobby switch; everywhere else the ante is called "вход", and the Ante table shows no blinds/level header. Poker UI is Bulgarian, but betting actions and hand names stay in English; server errors are translated in `services/pokerText.ts`.

### Frontend

- `App.tsx` switches games by URL hash (`#/`, `#/belote`, `#/poker`, and each game's rules at `#/belote/rules` / `#/poker/rules`); there is no router library. Rules pages share `components/rules/RulesLayout.tsx` and must match the engines' numbers. `BeloteApp.tsx` and `PokerApp.tsx` each own a SignalR connection, the reconnect/backoff logic, and the session token (in `sessionStorage`, via `services/session.ts` / `pokerSession.ts`).
- `BeloteApp` applies a snapshot only when its version is newer than the current one. `components/GameTable.tsx` lays out the table and runs the deal, cut, and trick animations.
- `src/types/game.ts` and `types/poker.ts` are written by hand to mirror the C# records, which serialize to camelCase. Change both sides together.

### Cross-cutting gotchas

- Table reactions (emojis and quick chats) are listed in `frontend/src/services/callouts.ts`, and **the server checks them against a hard-coded allow-list** in `RoomManager.SendReaction`. A new reaction must be added in both places, or the server rejects it. A test in `Rooms/CuttingAndTimerTests.cs` covers the list. Animated emojis are rendered in `components/AnimatedEmoji.tsx`, with their keyframes in `index.css`.
- Floating table UI (reaction menu, speech bubbles, drop button) depends on z-index layering inside `GameTable`'s `isolate` section. Check layout changes at phone (~375px), tablet (768px), and desktop widths. The hand, trick, and side players sit at fixed pixel offsets.
- Per-player preferences (sound, vibration, sort order, avatar/colour, felt and card-back theme) live in `services/settings.ts` (localStorage). Themes are CSS variables applied by `services/theme.ts`; the Belote and poker tables both use them, and poker's `SettingsMenu game="poker"` hides the Belote-only sort toggle. Avatar and colour are validated on the server (`Rooms/Appearance.cs`).
- Card and chip sounds are synthesized in `services/sound.ts`. Poker plays them from `services/pokerSounds.ts`, which compares each snapshot with the previous one (stacks, folds, board, actor), so nothing extra is sent by the server. Spoken bids and declarations are MP3s in `frontend/public/sounds/`, played through a queue so they never overlap. New voice clips go through `frontend/scripts/audio/process-voice.py` (needs ffmpeg) so their loudness matches the others.
- Rooms are private (unlisted) by default. The host lists one with `SetListing(isPublic, name)` on either hub; entry screens poll `ListPublicRooms` every 5 s (`services/usePublicRooms.ts`). Belote keeps listings in `RoomManager._listings` (remove them wherever a room is removed); poker keeps them on `PokerRoom`. Both share `Rooms/PublicRooms.cs` (`RoomNames.Normalize`, list order). Room codes in both games use the same 32-letter alphabet.
- Room tests that start a deal must get past the cutting phase first. Use `RoomTestExtensions.StartGameAfterCut` and `StartNextDealAfterCut`.
- Accounts are optional (`BelotRuse.Api/Accounts/`). Supabase Auth signs players in from the browser (`services/account.ts`, `@supabase/supabase-js`, loaded only when `GET /api/config` reports accounts on). The API checks the Bearer token against Supabase's JWKS (`SupabaseKeys`) and owns the data in Supabase Postgres via Npgsql: `GET`/`PUT /api/profile` (display name and table settings, validated by `ProfileRules`). New tables are numbered `Accounts/Migrations/*.sql` files that `DatabaseMigrator` applies at startup. Without `Supabase:Url`, `Supabase:PublishableKey` and `ConnectionStrings:Accounts` the site is guest-only, which is how CI and the smoke tests run. The profile page is `#/profile` (`components/ProfilePage.tsx`: photo, name, password; password changes go straight to Supabase). Photos are cropped to 256×256 in the browser (`services/photo.ts`), stored in the `avatars` table, and served at `/api/avatars/{userId}?v=…` (`PhotoRules` sniffs WebP/JPEG/PNG). Hubs and rooms are still anonymous: after joining or rejoining, a signed-in client calls `ShowPhoto(accessToken)` on either hub, the server checks the token (`AccountTokens`) and sets the seat's `Photo` itself. Never take a photo URL from the client. Setup is in `docs/deployment.md`.
- Finished games are saved for signed-in players (`Accounts/Matches.cs`, tables `matches` and `match_players`). The hub's `ShowPhoto(accessToken)` also sets the seat's `UserId`, which is never sent to clients. `RoomManager` records a Belote match when `MatchScoreboard.Winner` is first set; `PokerRooms.Settle` gives out poker places as players are knocked out, and records the tournament at `Complete`. Records go through `IMatchRecorder`, a queue that writes them to Postgres in the background, so the room lock never waits on the database. With accounts off it is `NoMatchRecorder`. A game that had a bot at any point (`_botMatches`) appears in history but not in win rates. `GET /api/profile/stats` feeds the profile page's Статистика card. The public `GET /api/leaderboard?game=belote|poker` (`Leaderboard`, cached for a minute; `#/leaderboard`) ranks players with at least five games without bots, and marks the caller's own row when they send a token.
- Belote ratings (`Accounts/Ratings.cs`, migration `004_ratings.sql`): Elo per signed-in player for bot-free Belote matches only, team strength = average of the seats (guests 1000), K 40 for the first 10 rated matches then 24. `PostgresMatchStore.Save` applies them in the match's transaction and stores each change in `match_players.rating_change`. `SupabasePlayerAccounts.Identify` returns the rating, `RoomManager.SetAccount` puts it on the seat (`RoomPlayerInfo.Rating`, public) and the UI shows ranks from `services/ranks.ts` (`components/ui/RankBadge.tsx`). The Belote leaderboard orders by rating; poker by win rate.
- Friends (`Accounts/Friends.cs`, `FriendEndpoints.cs`, migration `005_friends.sql`): each signed-in player has an 8-letter friend code (`friend_codes`); `friendships` holds requests and accepted pairs (one row per pair). `/api/friends` lists friends, requests and suggestions (signed-in people you played with in the last 60 days) and adds by code, or by id only for someone you played with. Online status and invites go through `Social/SocialHub.cs` at `/hubs/social`: a signed-in tab calls `Hello(token)`, `Presence` keeps connections and cached friend lists in memory and reads seats from `RoomManager.FindAccount` / `PokerRooms.FindAccount`. `Invite(friendId)` needs a friendship, an online friend and an unstarted, non-quick table, at most once per 30 s per friend. The frontend keeps one connection for every page (`services/social.ts`, `components/SocialLayer.tsx` shows invites); `#/friends` is `components/FriendsPage.tsx`, lobbies use `InviteFriendsButton`. Invites open `#/belote?room=CODE&join`, "Гледай" opens `?watch=CODE` (both games).
- Spectators (`Spectate(code)` on either hub) watch a room without a seat. `RoomManager._spectators` and `PokerRoom.Spectators` hold them, separately from the seated players, so every seat-based action already rejects them. Belote spectators get South's view with `YourHand` emptied, `LegalActions` null and `IsSpectator` set; poker spectators get `YourSeat` -1 and so see hole cards only at showdown. Spectators share the room's SignalR group, so anything sent to the whole group must stay public. The UI shows team names (`services/teams.ts`) instead of "Ние / Вие" for them.
- Quick match ("Бърза игра", Belote only): `FindMatch(name)` / `CancelMatch()` on `BelotHub` queue a player in `RoomManager.QuickMatch.cs`. `ActionTimerService` calls `ProcessQuickMatches()` each tick: four waiting people get a table at once; fewer get bots once the oldest has waited `ActionTiming:QuickMatchSeconds` (default 20). Each player gets their own `MatchFound(RoomSession)`; the queue gets `QueueChanged`. Quick rooms (`IsQuick`) start immediately, can't be listed, and offer "Нова бърза игра" at the end. `#/belote?quick` starts a search at once for signed-in players.
- Rule sets: a Belote room plays `ruse` (default) or `classic`, picked by the host in the lobby (`SetRuleSet` on `BelotHub`, locked once the game starts; quick rooms stay Ruse). `BelotRuse.Game/Scoring/RuleSets.cs` holds the presets; Classic has no kertik, no four aces in No Trump and a +90 No Trump capot (35 : 0). The deal's `GameState.RuleSet` carries the choice to every new deal and to `AnnouncementService`; `RoomManager.ScoringFor` and `OptionsFor` pick the scoring and scoreboard. The signed-off table is `docs/rules-classic.md`. The frontend copy is `services/ruleSets.ts`, and `tests/ruleSets.test.mjs` reads the C# presets so the numbers can't drift.
- Frontend structure: `hooks/useBeloteRoom.ts` and `hooks/usePokerRoom.ts` own each game's connection and actions; screens are in `components/belote/` and `components/poker/`; shared pieces and button styles are in `components/ui/`. Colours are Tailwind theme tokens in `index.css` (`felt-*`, `gold-*`, `ink`, `soft`, `line`, `muted`).
- Legal pages: `#/privacy`, `#/terms`, `#/cookies` (`components/legal/`, all routes in `services/routes.ts`). Operator name, contact email and database region live in `services/legal.ts`; if any is reset to a "[…]" placeholder, `legalDetailsMissing` makes the pages show a notice again. Keep the cookie page's storage list in step with what the app writes to `localStorage`/`sessionStorage`. Signed-in players can download their data (`GET /api/profile/export`) and delete their account (`DELETE /api/profile`: unlinks `match_players`, then deletes the `auth.users` row, which cascades to profile and photo).
- Monitoring is optional like accounts (`Monitoring/MonitoringOptions.cs`). `Sentry:Dsn` turns on server error reports (no PII, no bodies) and, through `/api/config`, lazy-loads `@sentry/react` in the browser (`services/monitoring.ts`, `components/ui/AppErrorBoundary.tsx`). `Analytics:UmamiWebsiteId` loads Umami's cookieless script; page views are sent by hand with the route only (never room codes), and product events go through `track()` with the names in `services/monitoringConfig.ts`. The CSP is built in `Monitoring/SecurityHeaders.cs` and only widens for configured services. Setup steps: `docs/monitoring-setup.md`.
- The home page (`components/GameDashboard.tsx`) is the landing page: hero, game cards, features, how-it-works and FAQ. SEO tags are in `index.html`. The canonical link, absolute share image (`public/og-image.png`), `robots.txt` and `sitemap.xml` come from `VITE_SITE_URL` at build time (`scripts/site.ts`, a plugin in `vite.config.ts`). In production the frontend can also run as a Render static site (`belotruse-web` in `render.yaml`) with `VITE_API_URL` pointing at the API. Game routes are wrapped in `components/ui/ServerWakeup.tsx`, which probes `/health` (`services/wakeup.ts`) and shows "Събуждаме сървъра…" while the free API wakes up.
- Deploy with one instance only. Room state is not shared, so any restart or redeploy ends active matches.
