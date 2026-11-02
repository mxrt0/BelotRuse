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
