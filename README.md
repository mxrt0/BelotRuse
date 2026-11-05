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

Set `VITE_API_URL=http://localhost:5081` in `frontend/.env.development`.
The API allows the frontend origin `http://localhost:5173`.
Open that address in four separate tabs, create a room, and join with its code.
Each tab keeps its own player session. The host starts the match once all four
players are connected.

## Cutting and turn timers

Every deal starts with a face-down deck. The player immediately before the
dealer in turn order clicks a card to cut it; no hands are revealed until the
cut is accepted. An all-pass redeal also starts with a fresh cut.

The server allows 15 seconds for a cut and 30 seconds for each bidding or playing
turn. On timeout it cuts at a random valid position, passes, or plays the first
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

## Verify

From the repository root:

```sh
dotnet test BelotRuse.slnx
```

From `frontend/`:

```sh
npm run build
npm run lint
```

There is currently no separate frontend automated test suite.
