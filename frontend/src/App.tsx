
import { useCallback, useEffect, useRef, useState } from "react";
import {
    HubConnection,
    HubConnectionBuilder,
    HubConnectionState,
    LogLevel
} from "@microsoft/signalr";

import type {
    RoomChanged,
    RoomSession,
    RoomSyncSnapshot
} from "./types/game";

import {
    clearSession,
    loadSession,
    saveSession
} from "./services/session";

const API_URL = import.meta.env.VITE_API_URL as string;

type ConnectionStatus =
    | "connecting"
    | "connected"
    | "reconnecting"
    | "disconnected";

const seats = ["North", "West", "South", "East"] as const;

const suitSymbols: Record<string, string> = {
    Clubs: "♣",
    Diamonds: "♦",
    Hearts: "♥",
    Spades: "♠"
};

const rankSymbols: Record<string, string> = {
    Seven: "7",
    Eight: "8",
    Nine: "9",
    Ten: "10",
    Jack: "J",
    Queen: "Q",
    King: "K",
    Ace: "A"
};

function getErrorMessage(error: unknown): string {
    return error instanceof Error
        ? error.message
        : String(error);
}

function App() {
    const connectionRef = useRef<HubConnection | null>(null);
    const roomCodeRef = useRef<string | null>(null);
    const versionRef = useRef(-1);
    const syncRunningRef = useRef(false);
    const syncPendingRef = useRef(false);

    const [status, setStatus] =
        useState<ConnectionStatus>("connecting");

    const [roomState, setRoomState] =
        useState<RoomSyncSnapshot | null>(null);

    const [displayName, setDisplayName] = useState("");
    const [roomCodeInput, setRoomCodeInput] = useState("");

    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const applySnapshot = useCallback(
        (snapshot: RoomSyncSnapshot) => {
            if (snapshot.room.code !== roomCodeRef.current) {
                return;
            }

            if (snapshot.version < versionRef.current) {
                return;
            }

            versionRef.current = snapshot.version;
            setRoomState(snapshot);
        },
        []
    );

    const syncRoom = useCallback(async () => {
        const connection = connectionRef.current;

        if (
            !connection ||
            !roomCodeRef.current ||
            connection.state !== HubConnectionState.Connected
        ) {
            return;
        }

        syncPendingRef.current = true;

        if (syncRunningRef.current) {
            return;
        }

        syncRunningRef.current = true;

        try {
            while (syncPendingRef.current) {
                syncPendingRef.current = false;

                const snapshot =
                    await connection.invoke<RoomSyncSnapshot>("SyncRoom");

                // Only accept a response from the active connection.
                if (connectionRef.current !== connection) {
                    return;
                }

                applySnapshot(snapshot);
            }
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            syncRunningRef.current = false;
        }
    }, [applySnapshot]);

    useEffect(() => {
        let disposed = false;

        const connection = new HubConnectionBuilder()
            .withUrl(`${API_URL}/hubs/belot`)
            .withAutomaticReconnect()
            .configureLogging(LogLevel.Warning)
            .build();

        connectionRef.current = connection;

        const restoreSession = async () => {
            const saved = loadSession();

            if (!saved) {
                return;
            }

            roomCodeRef.current = saved.roomCode;
            versionRef.current = -1;

            try {
                const snapshot =
                    await connection.invoke<RoomSyncSnapshot>(
                        "RejoinRoom",
                        saved.roomCode,
                        saved.reconnectToken
                    );

                if (!disposed) {
                    applySnapshot(snapshot);
                }
            } catch (err) {
                if (!disposed) {
                    setError(
                        `Could not restore your session: ${getErrorMessage(err)}`
                    );
                    clearSession();
                    roomCodeRef.current = null;
                    versionRef.current = -1;
                    setRoomState(null);
                }
            }
        };

        connection.on("RoomChanged", (update: RoomChanged) => {
            if (
                update.roomCode === roomCodeRef.current &&
                update.version > versionRef.current
            ) {
                void syncRoom();
            }
        });

        connection.on("RoomClosed", () => {
            clearSession();
            roomCodeRef.current = null;
            versionRef.current = -1;
            setRoomState(null);
            setError("The room has been closed.");
        });

        connection.onreconnecting(() => {
            if (!disposed) {
                setStatus("reconnecting");
            }
        });

        connection.onreconnected(async () => {
            if (disposed) {
                return;
            }

            setStatus("connected");

            await restoreSession();
            await syncRoom();
        });

        connection.onclose(() => {
            if (!disposed) {
                setStatus("disconnected");
                setError(
                    "Connection lost. Refresh the page to reconnect."
                );
            }
        });

        const start = async () => {
            try {
                await connection.start();

                if (disposed) {
                    await connection.stop();
                    return;
                }

                setStatus("connected");
                await restoreSession();
            } catch (err) {
                if (!disposed) {
                    setStatus("disconnected");
                    setError(getErrorMessage(err));
                }
            }
        };

        void start();

        return () => {
            disposed = true;

            if (connectionRef.current === connection) {
                connectionRef.current = null;
            }

            void connection.stop();
        };
    }, [applySnapshot, syncRoom]);

    const invoke = async <T,>(
        method: string,
        ...args: unknown[]
    ): Promise<T> => {
        const connection = connectionRef.current;

        if (
            !connection ||
            connection.state !== HubConnectionState.Connected
        ) {
            throw new Error("Not connected to the server.");
        }

        return connection.invoke<T>(method, ...args);
    };

    const createRoom = async () => {
        if (!displayName.trim()) {
            setError("Enter your display name.");
            return;
        }

        setBusy(true);
        setError(null);

        try {
            const session = await invoke<RoomSession>(
                "CreateRoom",
                displayName.trim()
            );

            saveSession({
                roomCode: session.room.code,
                reconnectToken: session.reconnectToken
            });

            roomCodeRef.current = session.room.code;
            versionRef.current = -1;

            await syncRoom();
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const joinRoom = async () => {
        if (!displayName.trim() || !roomCodeInput.trim()) {
            setError("Enter your name and room code.");
            return;
        }

        setBusy(true);
        setError(null);

        try {
            const session = await invoke<RoomSession>(
                "JoinRoom",
                roomCodeInput.trim().toUpperCase(),
                displayName.trim()
            );

            saveSession({
                roomCode: session.room.code,
                reconnectToken: session.reconnectToken
            });

            roomCodeRef.current = session.room.code;
            versionRef.current = -1;

            await syncRoom();
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const startGame = async () => {
        setBusy(true);
        setError(null);

        try {
            await invoke("StartGame");

            // Read the authoritative private game state.
            await syncRoom();
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const leaveRoom = async () => {
        setBusy(true);
        setError(null);

        try {
            await invoke("LeaveRoom");

            clearSession();
            roomCodeRef.current = null;
            versionRef.current = -1;
            setRoomState(null);
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const room = roomState?.room;
    const game = roomState?.game;
    const bidding = roomState?.bidding;

    // Before a game starts, identify the host using the
    // saved host session and an explicit server-side flag.
    // For now, find host ownership in the room lobby by
    // matching the display name supplied at creation.
    const isLobbyHost =
    room?.players.some(
        player =>
            player.isHost &&
            player.seat === roomState?.yourSeat
    ) ?? false;

    const canStart =
        room !== undefined &&
        !game &&
        room.canStart &&
        isLobbyHost &&
        status === "connected" &&
        !busy;

return (
    <main className="min-h-screen bg-felt-950 text-slate-100 selection:bg-gold-500/30">
        <div className="pointer-events-none fixed inset-x-0 top-0 h-112.5 bg-[radial-gradient(ellipse_at_top,#193d30_0%,transparent_70%)]" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-7">
            {/* Header */}
            <header className="flex h-20 items-center justify-between border-b border-felt-700">
                <div className="flex items-center gap-3">
                    <span className="text-4xl text-gold-500">♠</span>
                    <span className="text-2xl font-bold tracking-tight">
                        Belot<span className="text-gold-500">Room</span>
                    </span>
                </div>

                <div className="flex items-center gap-2 text-sm capitalize text-muted">
                    <span
                        className={`h-2.5 w-2.5 rounded-full ${
                            status === "connected"
                                ? "bg-emerald-400"
                                : status === "connecting" ||
                                    status === "reconnecting"
                                  ? "bg-amber-400"
                                  : "bg-red-400"
                        }`}
                    />
                    {status}
                </div>
            </header>

            {/* Error */}
            {error && (
                <div
                    role="alert"
                    className="mt-5 flex items-center justify-between gap-4 rounded-xl border border-red-900/60 bg-red-950/60 px-5 py-4 text-sm text-red-200"
                >
                    <span>{error}</span>
                    <button
                        type="button"
                        onClick={() => setError(null)}
                        className="cursor-pointer text-xl text-red-300 transition hover:text-white"
                        aria-label="Dismiss error"
                    >
                        ×
                    </button>
                </div>
            )}

            {!room ? (
                /* Welcome screen */
                <section className="mx-auto flex max-w-lg flex-col items-center py-16 text-center sm:py-24">
                    <div className="mb-7 flex h-20 w-20 items-center justify-center rounded-2xl border border-gold-500/20 bg-gold-500/10 text-5xl text-gold-500">
                        ♠
                    </div>

                    <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
                        Belot with your{" "}
                        <span className="text-gold-500">friends.</span>
                    </h1>

                    <p className="mt-5 max-w-md text-base leading-7 text-muted">
                        Create a private room, invite three friends,
                        and enjoy Belot together. No ads, no distractions.
                    </p>

                    <div className="mt-10 w-full rounded-2xl border border-felt-700 bg-felt-800 p-6 text-left shadow-2xl shadow-black/20 sm:p-8">
                        <label
                            htmlFor="display-name"
                            className="mb-2 block text-sm font-medium text-slate-200"
                        >
                            Your name
                        </label>

                        <input
                            id="display-name"
                            maxLength={24}
                            value={displayName}
                            onChange={(e) =>
                                setDisplayName(e.target.value)
                            }
                            placeholder="Enter your name"
                            className="mb-5 w-full rounded-lg border border-felt-700 bg-felt-900 px-4 py-3 text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-gold-500"
                        />

                        <button
                            type="button"
                            disabled={busy || status !== "connected"}
                            onClick={createRoom}
                            className="w-full cursor-pointer rounded-lg bg-gold-500 px-5 py-3.5 font-bold text-felt-950 transition hover:bg-gold-400 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {busy ? "Please wait..." : "Create room"}
                        </button>

                        <div className="my-7 flex items-center gap-4">
                            <div className="h-px flex-1 bg-felt-700" />
                            <span className="text-xs text-muted">
                                OR JOIN A ROOM
                            </span>
                            <div className="h-px flex-1 bg-felt-700" />
                        </div>

                        <label
                            htmlFor="room-code"
                            className="mb-2 block text-sm font-medium text-slate-200"
                        >
                            Room code
                        </label>

                        <input
                            id="room-code"
                            maxLength={6}
                            value={roomCodeInput}
                            onChange={(e) =>
                                setRoomCodeInput(
                                    e.target.value.toUpperCase()
                                )
                            }
                            placeholder="ABC123"
                            className="mb-5 w-full rounded-lg border border-felt-700 bg-felt-900 px-4 py-3 font-mono tracking-[0.2em] text-slate-100 uppercase outline-none transition placeholder:text-slate-500 focus:border-gold-500"
                        />

                        <button
                            type="button"
                            disabled={busy || status !== "connected"}
                            onClick={joinRoom}
                            className="w-full cursor-pointer rounded-lg border border-felt-700 bg-[#2a3d32] px-5 py-3.5 font-semibold text-slate-100 transition hover:bg-[#3b5444] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            Join room
                        </button>
                    </div>

                    <p className="mt-6 text-xs text-slate-500">
                        Free multiplayer Belot · Four players · Private rooms
                    </p>
                </section>
            ) : (
                /* Room screen */
                <section className="py-10 sm:py-14">
                    <div className="mb-9 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
                        <div>
                            <p className="mb-2 text-xs font-bold tracking-[0.25em] text-gold-500">
                                PRIVATE ROOM
                            </p>

                            <h1 className="font-mono text-4xl font-extrabold tracking-[0.15em] sm:text-5xl">
                                {room.code}
                            </h1>

                            <p className="mt-3 text-sm text-muted">
                                {room.players.length}/4 players
                                <span className="mx-2 text-felt-700">
                                    |
                                </span>
                                {game
                                    ? "Game in progress"
                                    : "Waiting for players"}
                            </p>
                        </div>

                        <div className="flex gap-3">
                            <button
                                type="button"
                                onClick={() =>
                                    void navigator.clipboard.writeText(
                                        room.code
                                    )
                                }
                                className="flex-1 cursor-pointer rounded-lg border border-felt-700 bg-felt-800 px-5 py-3 text-sm font-semibold transition hover:bg-[#263d30] sm:flex-none"
                            >
                                Copy code
                            </button>

                            <button
                                type="button"
                                onClick={leaveRoom}
                                disabled={
                                    busy || status !== "connected"
                                }
                                className="flex-1 cursor-pointer rounded-lg border border-red-900/50 bg-red-950/40 px-5 py-3 text-sm font-semibold text-red-300 transition hover:bg-red-950/80 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
                            >
                                Leave room
                            </button>
                        </div>
                    </div>

                    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
                        {/* Players panel */}
                        <section className="min-w-0 rounded-2xl border border-felt-700 bg-felt-800 p-5 shadow-xl shadow-black/10 sm:p-7">
                            <div className="mb-6 flex items-center justify-between">
                                <h2 className="text-xl font-bold">
                                    Players
                                </h2>
                                <span className="rounded-full bg-felt-700 px-3 py-1 text-xs text-muted">
                                    {room.players.filter(
                                        (p) => p.isConnected
                                    ).length}{" "}
                                    online
                                </span>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                {seats.map((seat) => {
                                    const player = room.players.find(
                                        (p) => p.seat === seat
                                    );

                                    const isYou =
                                        seat === roomState?.yourSeat;

                                    return (
                                        <div
                                            key={seat}
                                            className={`relative flex min-h-36 flex-col gap-2 rounded-xl border p-4 transition ${
                                                isYou
                                                    ? "border-gold-500/60 bg-gold-500/5"
                                                    : "border-felt-700 bg-felt-900"
                                            }`}
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-bold uppercase tracking-wider text-gold-500">
                                                    {seat}
                                                </span>

                                                {isYou && (
                                                    <span className="rounded bg-gold-500/15 px-2 py-0.5 text-[10px] font-semibold text-gold-400">
                                                        YOU
                                                    </span>
                                                )}
                                            </div>

                                            {player ? (
                                                <>
                                                    <strong className="wrap-break-word text-sm sm:text-base">
                                                        {player.displayName}
                                                    </strong>

                                                    <div className="mt-auto flex flex-wrap items-center gap-2">
                                                        <span
                                                            className={`flex items-center gap-1.5 text-xs ${
                                                                player.isConnected
                                                                    ? "text-emerald-400"
                                                                    : "text-amber-400"
                                                            }`}
                                                        >
                                                            <span
                                                                className={`h-1.5 w-1.5 rounded-full ${
                                                                    player.isConnected
                                                                        ? "bg-emerald-400"
                                                                        : "bg-amber-400"
                                                                }`}
                                                            />
                                                            {player.isConnected
                                                                ? "Online"
                                                                : "Offline"}
                                                        </span>

                                                        {player.isHost && (
                                                            <span className="rounded bg-gold-500/15 px-2 py-0.5 text-[10px] font-semibold text-gold-400">
                                                                HOST
                                                            </span>
                                                        )}
                                                    </div>
                                                </>
                                            ) : (
                                                <div className="mt-3 flex flex-1 items-center text-sm text-muted">
                                                    Waiting for player...
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>

                            {!game && (
                                <div className="mt-7 border-t border-felt-700 pt-6">
                                    <button
                                        type="button"
                                        disabled={!canStart}
                                        onClick={startGame}
                                        className="w-full cursor-pointer rounded-lg bg-gold-500 px-5 py-3.5 font-bold text-felt-950 transition hover:bg-gold-400 disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                        Start game
                                    </button>

                                    <p className="mt-3 text-center text-xs text-muted">
                                        The host can start when all four
                                        players are connected.
                                    </p>
                                </div>
                            )}
                        </section>

                        {/* Game panel */}
                        <section className="min-w-0 rounded-2xl border border-felt-700 bg-felt-800 p-5 shadow-xl shadow-black/10 sm:p-7">
                            <h2 className="mb-6 text-xl font-bold">
                                {game ? "Your game" : "Game preview"}
                            </h2>

                            {!game ? (
                                <div className="flex min-h-72 flex-col items-center justify-center rounded-xl border border-dashed border-felt-700 bg-felt-900/50 px-5 text-center">
                                    <span className="mb-5 text-6xl text-gold-500">
                                        ♠
                                    </span>
                                    <h3 className="text-lg font-semibold">
                                        Ready for a match?
                                    </h3>
                                    <p className="mt-2 max-w-xs text-sm leading-6 text-muted">
                                        Invite three friends using your
                                        room code to begin playing.
                                    </p>
                                </div>
                            ) : (
                                <div>
                                    <div className="mb-8 grid grid-cols-2 gap-3">
                                        {[
                                            ["Your seat", game.yourSeat],
                                            ["Phase", game.phase],
                                            ["Dealer", game.dealerSeat],
                                            [
                                                "Current turn",
                                                game.currentPlayerSeat
                                            ],
                                            [
                                                "Contract",
                                                bidding?.contract ??
                                                    bidding?.highestBid ??
                                                    "Not selected"
                                            ]
                                        ].map(([label, value]) => (
                                            <div
                                                key={label}
                                                className="rounded-lg border border-felt-700 bg-felt-900/60 p-4"
                                            >
                                                <p className="mb-2 text-xs text-muted">
                                                    {label}
                                                </p>
                                                <p className="font-semibold text-slate-100">
                                                    {value}
                                                </p>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="mb-4 flex items-center justify-between">
                                        <h3 className="text-base font-bold">
                                            Your hand
                                        </h3>
                                        <span className="rounded-full bg-felt-700 px-3 py-1 text-xs text-muted">
                                            {game.yourHand.length} cards
                                        </span>
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        {game.yourHand.map((card) => {
                                            const isRed =
                                                card.suit === "Hearts" ||
                                                card.suit === "Diamonds";

                                            return (
                                                <div
                                                    key={`${card.suit}-${card.rank}`}
                                                    className={`flex h-24 w-16 flex-col justify-between rounded-lg border border-white/70 bg-[#f7f6ee] p-2.5 font-bold shadow-md shadow-black/20 ${
                                                        isRed
                                                            ? "text-red-600"
                                                            : "text-slate-900"
                                                    }`}
                                                >
                                                    <span className="text-xl leading-none">
                                                        {rankSymbols[
                                                            card.rank
                                                        ] ?? card.rank}
                                                    </span>
                                                    <span className="self-end text-2xl leading-none">
                                                        {suitSymbols[
                                                            card.suit
                                                        ] ?? card.suit}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    <p className="mt-6 text-xs leading-6 text-muted">
                                        Bidding and interactive card
                                        controls will be added to the
                                        playing table next.
                                    </p>
                                </div>
                            )}
                        </section>
                    </div>
                </section>
            )}
        </div>
    </main>
);

}

export default App;
