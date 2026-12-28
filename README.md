# Kartarena

The code still uses its first name, BelotRuse (repository, projects, storage keys); players see Kartarena.

A multiplayer card-game site in Bulgarian and English. Play with friends, strangers or bots, in the browser, on a phone or a computer, with no sign-up needed.

- **Belot**: four players in two teams, with Ruse or classic scoring and optional house rules. Bots come in three levels (easy, normal and hard) and can fill any empty seat.
- **Santase (66)**: two players, against a friend or a bot.
- **Texas Hold'em**: a poker tournament with rising blinds, or an ante variant.

Other features:
- **Tables:** rooms are private by default; the host can list one publicly. Quick match ("Бърза игра") seats you with others, or with bots if nobody turns up. Spectators can watch any table.
- **Reconnecting:** if your connection drops, you get your seat back with the same hand and deadline.
- **Accounts (optional):** a profile and photo, game history and stats, ratings and ranks, a leaderboard, friends with online status and table invites, and muting and blocking.
- **Personal settings:** table themes, sounds and spoken bids.

## How it's built

| Folder | What's in it |
| --- | --- |
| `frontend/` | React 19, TypeScript, Vite 8 and Tailwind 4. One app, routed by URL hash (`#/belote`, `#/santase`, `#/poker`, …), with each page loaded on demand. |
| `backend/BelotRuse.Api/` | ASP.NET Core (.NET 10): the SignalR hubs (`/hubs/belot`, `/hubs/santase`, `/hubs/poker`, `/hubs/social`), the account API and the built frontend. |
| `backend/BelotRuse.Game/` | The game engines, with no web code: Belot dealing, bidding, tricks, declarations and scoring; Santase; poker; and the bots. |
| `backend/BelotRuse.Tests/` | NUnit tests for the engines, rooms, bots and accounts. |
| `docs/` | Deployment and monitoring setup, and the signed-off rules for classic Belot and Santase. |

**The server holds all game state.** Each player gets their own snapshot: their own cards, the public table, and the moves they're allowed to make. Bots decide from the same view a player would have, so they never see hidden cards.

**Rooms live in memory.** Restarting the server ends every game in progress, so run one instance and deploy between games. A room whose players have all left expires after 30 minutes.

**Accounts are optional.** Sign-in uses Supabase Auth, and profiles, matches, ratings, friends and blocks are stored in Supabase Postgres. Without that configuration the site runs guest-only, which is how CI and local development run by default. Setup is in [docs/deployment.md](docs/deployment.md).

[CLAUDE.md](CLAUDE.md) has a fuller architecture tour for contributors.

## Run locally

You need the .NET 10 SDK and Node.js 22.17+ or 24.

Start the API from the repository root. It runs on `http://localhost:5081`:

```sh
dotnet run --project backend/BelotRuse.Api --launch-profile http
```

In another terminal, start the frontend:

```sh
cd frontend
npm ci
npm run dev
```

Open the address Vite prints. It forwards `/hubs` and `/api` to the API.
- **Belot:** create a room and add bots, or open more tabs and join with the room code. Each tab is its own player.
- **Santase:** works the same way, with two seats.
- **Poker:** needs at least two players.

To point the frontend at a different API, set `VITE_API_URL` when building, and add the frontend's origin to the API's `Cors:AllowedOrigins`.

## Tests

```sh
dotnet test BelotRuse.slnx          # backend, from the repository root
```

```sh
cd frontend
npm run lint
npm test                            # node --test over tests/*.test.mjs
npm run build                       # type-check and production build
```

If the API is already running, `dotnet test` can't rebuild its locked DLLs. Stop the API first.

The smoke scripts play real games against a running server:
- `smoke.mjs`: a four-player Belot deal with a reconnect;
- `belote-bots-smoke.mjs`: a Belot game with bots;
- `santase-smoke.mjs`: a Santase deal;
- `poker-smoke.mjs`: poker hands.

```sh
cd frontend
node scripts/smoke.mjs              # also belote-bots-smoke.mjs, santase-smoke.mjs, poker-smoke.mjs
```

The scripts target `http://127.0.0.1:8080` by default; set `SMOKE_BASE_URL` to test another server.

On every push and pull request, GitHub Actions runs lint, the frontend tests, the build, the backend tests, a Docker build, and all four smoke scripts against the image.

## Game details

**Cutting and timers (Belot).**
- Each deal starts with a face-down deck. The player before the dealer clicks a card to cut, and no hands are shown until the cut is made.
- Players get 15 seconds to cut and 30 seconds per bid or card.
- When time runs out, the server cuts at random, passes, or plays the first legal card.
- A player who drops keeps their clock running, and gets the same deadline back after reconnecting.
- The timings are set with `ActionTiming:CutSeconds` and `ActionTiming:TurnSeconds`.

**Dropping the cards.** From the second trick on, a player can lay down the rest of their hand when the server can prove they win every remaining trick, however the others play. This works in suit contracts, No Trump and All Trumps. It's blocked while an undeclared belote is still in someone's hand. The remaining hands are shown for four seconds before the result.

**Leaving.**
- Leaving a game in progress hands your seat to a bot, so the others can finish.
- Quick-match tables seat everyone at once, start straight away, and fill with bots after 20 seconds (`ActionTiming:QuickMatchSeconds`).

**Rules pages.** Each game has a rules page in the app, pre-rendered as plain HTML at `/pravila/belot/`, `/pravila/santase/` and `/pravila/poker/` so search engines can index them.

## Deployment

Production runs on Render's free plan, as described in [docs/deployment.md](docs/deployment.md), with manual deploys. The [`render.yaml`](render.yaml) Blueprint defines two services:
- `belotruse`: the API in Docker;
- `belotruse-web`: an optional static site for the frontend.

The Dockerfile builds the frontend and API into one image, which serves the site and SignalR from the same origin:

```sh
docker build -t belotruse .
docker run --rm -p 127.0.0.1:8080:8080 belotruse     # then open http://localhost:8080
```

- **Health and user:** `GET /health` reports readiness. The image runs as the .NET image's unprivileged user.
- **Behind a proxy:** put the app behind an HTTPS proxy that forwards WebSocket upgrades and `X-Forwarded-Proto`, and keep the app's own port private.
  - If the proxy isn't on loopback, set `ReverseProxy__KnownProxies__0` to its IP, so forwarded headers are trusted only from it.
  - Set `AllowedHosts` to your domain.
  - Hosts that already enforce HTTPS can set `Hosting__HttpsRedirect=false`.
- **Optional services:** error reports (Sentry) and cookieless analytics (Umami) are off unless configured; see [docs/monitoring-setup.md](docs/monitoring-setup.md).

Run a single instance: room state isn't shared, so a second replica or a redeploy ends active games.
