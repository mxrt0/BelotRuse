# BelotRuse frontend

React and TypeScript client using Vite, Tailwind, and SignalR.
See the [repository README](../README.md) for local setup and verification.

- `src/App.tsx`: connection lifecycle, reconnection, room synchronization, and lobby.
- `src/components/GameTable.tsx`: player seating, tricks, hand, and match score.
- `src/components/BiddingPanel.tsx`: bids and contract selection.
- `src/components/AnnouncementPanel.tsx`: available combinations.
- `src/components/PlayingCard.tsx`: card rendering and selection.
- `src/types/game.ts`: server snapshot types.
- `src/services/session.ts`: browser session storage and legacy session migration.
