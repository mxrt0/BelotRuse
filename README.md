# BelotRuse

Private, four-player multiplayer Belot with Ruse scoring rules.

## Repository

- `frontend/`: React, TypeScript, Vite, and Tailwind interface.
- `backend/BelotRuse.Api/`: ASP.NET Core API and SignalR hub at `/hubs/belot`.
- `backend/BelotRuse.Game/`: game engine, legal moves, announcements, and scoring.
- `backend/BelotRuse.Tests/`: NUnit engine and room tests.

The server owns game state and supplies private, versioned snapshots with each
player's legal actions. Rooms and matches are held in memory; restarting the
backend clears them. Browser session storage holds the token for reconnection.
The client retries startup and dropped connections automatically. Rejoining
restores the seat, private hand, bids, trick, and original action deadline.
Fully disconnected rooms expire after 30 minutes. Returning or joining a lobby
cancels that expiry. Configure it with `RoomLifecycle:AbandonedMinutes`.

## Run locally

Requires the .NET 10 SDK and Node.js compatible with Vite 8.

Start the backend from the repository root:

```sh
dotnet run --project backend/BelotRuse.Api --launch-profile http
```

In another terminal, start the frontend:

```sh
cd frontend
npm ci
npm run dev
```

Vite proxies `/hubs` to `http://localhost:5081` by default.
An optional `VITE_API_URL` overrides the backend URL at frontend build time.
For a separate frontend origin, configure the API's `Cors:AllowedOrigins` list.
Open that address in four separate tabs, create a room, and join with its code.
Each tab keeps its own player session. The host starts the match once all four
players are connected.

## Cutting and turn timers

Every deal starts with a face-down deck. The player immediately before the
dealer in turn order clicks a card to cut it; no hands are revealed until the
cut is accepted. An all-pass redeal also starts with a fresh cut.

The server allows 15 seconds for a cut and 30 seconds for each bidding or playing
turn. The clock starts after a three-second pause following a cut or accepted
contract, and a four-second pause following four passes. On timeout it cuts at
a random valid position, passes, or plays the first
legal card without claiming optional announcements. Declaring a combination does
not extend the turn. The clock continues through disconnection and resumes from
the same deadline after reconnection. Deal results wait for the host as before.

Durations can be configured with `ActionTiming:CutSeconds` and
`ActionTiming:TurnSeconds` in the backend configuration.

## Automatic finish

The drop-cards action is available at the start of a trick after the first trick
has finished, with all four players connected. It requires proof that the current
player wins every remaining trick regardless of legal play order. This supports
suit contracts, No Trump, and All Trump, including mixed-suit hands.

Dropping is blocked while an undeclared belote pair remains in a player's hand.
Automatic completion uses the normal card-play and scoring rules. The proof
search is bounded; if it cannot establish a guarantee within its limit, play
continues normally.

An accepted drop reveals all remaining hands for four seconds before the result.
The next deal cannot skip this reveal.

## Production package

The first free-hosting target is described in
[the Render deployment guide](docs/deployment.md). The root Blueprint provides
a single Free service with manual deployments and a free HTTPS address.

The Dockerfile builds the frontend and API into one image. The API serves the
frontend and SignalR from the same origin, so a production API URL or CORS
exception is unnecessary for this setup.

```sh
docker build -t belotruse .
docker run --rm -p 127.0.0.1:8080:8080 belotruse
```

Open `http://localhost:8080` for a local package check. `GET /health` reports
process readiness. The image runs as the .NET image's unprivileged app user.
In production, place this HTTP port behind an HTTPS ingress with WebSocket
support, retain the host's origin, and allow long-lived SignalR connections.
Keep the application port private. Configure allowed hosts for the chosen
domain with `AllowedHosts`, and use `Cors__AllowedOrigins__0` only if hosting
the frontend on a separate origin.
Set `ReverseProxy__KnownProxies__0` to the ingress proxy's IP when it is not
loopback, so forwarded HTTPS and client IP headers are accepted only from that
proxy. The ingress must set `X-Forwarded-Proto` and forward WebSocket upgrades.
Hosts that enforce HTTPS at their edge can explicitly set
`Hosting__HttpsRedirect=false`. Keep the internal application port private.

Use one application instance. Room state is in memory, so deployments, crashes,
or restarts end active matches. Multiple replicas require shared room state and
SignalR scale-out, which are outside this release. Plan deployments between
matches. Reconnection covers network interruptions while the process survives.
Browser tabs retain separate sessions. Closing a tab removes its session token.
If browser storage is blocked, credentials remain available for reconnection
within the current page, but a reload cannot restore that session.
Explicitly leaving an active game closes the room for all four players.

To check a running package from the frontend directory:

```sh
npm ci
node scripts/smoke.mjs
```

The smoke script defaults to `http://127.0.0.1:8080`. Set `SMOKE_BASE_URL` to
test another staging address. It creates a disposable four-player room, restores
a seat using its token, checks private hands and bid history, completes a deal,
starts the next deal, and leaves the room.

GitHub Actions runs frontend reconnection tests, lint, compilation, all solution tests, a container
build, and the live smoke script on pushes and pull requests.

## Verify

From the repository root:

```sh
dotnet test BelotRuse.slnx
```

From `frontend/`:

```sh
npm run build
npm run lint
npm test
```

The frontend tests run on Node.js 22.17+ or 24 and cover session storage, credential
rejection, and reconnect backoff. The live smoke script covers the published
four-player game flow.
