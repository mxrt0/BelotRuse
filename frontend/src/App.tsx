
import { useCallback, useEffect, useRef, useState } from "react";
import {
    HubConnection,
    HubConnectionBuilder,
    HubConnectionState,
    LogLevel
} from "@microsoft/signalr";

import type {
    AvailableAnnouncement,
    PlayerCallout,
    VisibleCallout,
    RoomChanged,
    RoomSession,
    RoomSyncSnapshot
} from "./types/game";

import {
    clearSession,
    loadSession,
    saveSession
} from "./services/session";

import GameTable from "./components/GameTable";
import { calloutText } from "./services/callouts";
import type { CardDto } from "./types/game";

const API_URL = import.meta.env.VITE_API_URL as string;

type ConnectionStatus =
    | "connecting"
    | "connected"
    | "reconnecting"
    | "disconnected";

const seats = ["North", "West", "South", "East"] as const;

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
    const [callouts, setCallouts] = useState<VisibleCallout[]>([]);
    const [roomCodeInput, setRoomCodeInput] = useState("");

    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const applySnapshot = useCallback(
    (snapshot: RoomSyncSnapshot) => {
        // Ignore snapshots from an old room.
        if (snapshot.room.code !== roomCodeRef.current) {
            return;
        }

        // Ignore responses older than the latest accepted state.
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
                setError(null);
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
        const calloutTimers = new Set<number>();

        connection.on("PlayerCalled", (call: PlayerCallout) => {
            if (disposed || call.roomCode !== roomCodeRef.current) return;
            const text = calloutText(call);
            if (!text) return;
            const id = crypto.randomUUID();
            const announcementKinds = ["Sequence", "FourOfAKind", "Belote"];
            setCallouts(previous => [
                ...previous.filter(item => item.seat !== call.seat || item.roomCode !== call.roomCode ||
                    (announcementKinds.includes(call.kind) && announcementKinds.includes(item.kind))),
                { id, roomCode: call.roomCode, seat: call.seat, kind: call.kind, text }
            ].slice(-12));
            const timer = window.setTimeout(() => {
                calloutTimers.delete(timer);
                setCallouts(previous => previous.filter(item => item.id !== id));
            }, 4000);
            calloutTimers.add(timer);
        });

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
            setCallouts([]);
            clearSession();
            roomCodeRef.current = null;
            versionRef.current = -1;
            setRoomState(null);
            setError("The room has been closed.");
        });

        connection.onreconnecting(() => {
            setCallouts([]);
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
            for (const timer of calloutTimers) window.clearTimeout(timer);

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

    const submitBid = async (
    action: "Pass" | "Bid" | "Contra" | "Recontra",
    contract?: string
): Promise<void> => {
    if (busy) return;

    setBusy(true);
    setError(null);

    try {
        await invoke("SubmitBid", {
            action,
            contract: contract ?? null
        });

        await syncRoom();
    } catch (err) {
        setError(getErrorMessage(err));
    } finally {
        setBusy(false);
    }
};

const playCard = async (
    card: CardDto,
    announceBelote: boolean
): Promise<boolean> => {
    if (busy) return false;

    setBusy(true);
    setError(null);

    try {
        await invoke("PlayCard", {
            suit: card.suit,
            rank: card.rank,
            announceBelote
        });

        await syncRoom();
        return true;
    } catch (err) {
        setError(getErrorMessage(err));

        // Keep the card selected after a rejected move.
        await syncRoom();

        return false;
    } finally {
        setBusy(false);
    }
};

const declareAnnouncement = async (
    announcements: AvailableAnnouncement[]
): Promise<boolean> => {
    if (busy) return false;

    setBusy(true);
    setError(null);

    try {
        for (const announcement of announcements) {
            await invoke("DeclareAnnouncement", {
                kind: announcement.kind,
                suit: announcement.suit,
                startingRank: announcement.startingRank,
                rank: announcement.rank
            });
        }

        await syncRoom();
        return true;
    } catch (err) {
        setError(getErrorMessage(err));
        await syncRoom();
        return false;
    } finally {
        setBusy(false);
    }
};

const cutDeck = async (position: number): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
        await invoke("CutDeck", position);
        await syncRoom();
        return true;
    } catch (err) {
        setError(getErrorMessage(err));
        await syncRoom();
        return false;
    } finally { setBusy(false); }
};

const nextDeal = async (): Promise<void> => {
    if (busy) return;

    setBusy(true);
    setError(null);

    try {
        await invoke("NextDeal");
        await syncRoom();
    } catch (err) {
        setError(getErrorMessage(err));
    } finally {
        setBusy(false);
    }
};

const dropRemaining = async (): Promise<void> => {
    if (busy) return;

    setBusy(true);
    setError(null);

    try {
        await invoke("DropRemaining");
        await syncRoom();
    } catch (err) {
        setError(getErrorMessage(err));
    } finally {
        setBusy(false);
    }
};

    const room = roomState?.room;
    const game = roomState?.game;
    // Identify the host by the seat in the server snapshot.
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
    <main className="min-h-screen bg-[#0b1413] text-[#f6f4eb] selection:bg-amber-400/30">
        <div className="pointer-events-none fixed inset-x-0 top-0 h-112.5 bg-[radial-gradient(ellipse_at_top,#193d30_0%,transparent_70%)]" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-7">
            {/* Header */}
            <header className={`flex items-center justify-between border-b border-[#29463b] ${game ? "h-12" : "h-20"}`}>
                <div className="flex items-center gap-3">
                    <span className="text-4xl text-gold-500">♠</span>
                    <span className="text-2xl font-bold tracking-tight">
                        Belot<span className="text-gold-500">Ruse</span>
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
                <section className={game ? "py-3" : "py-10 sm:py-14"}>
                    <div className={game ? "mb-3 flex items-center justify-between gap-3" : "mb-9 flex flex-col justify-between gap-5 sm:flex-row sm:items-center"}>
                        <div>
                            <p className={game ? "hidden" : "mb-2 text-xs font-bold tracking-[0.25em] text-gold-500"}>
                                PRIVATE ROOM
                            </p>

                            <h1 className={game ? "font-mono text-xs tracking-widest text-muted" : "font-mono text-4xl font-extrabold tracking-[0.15em] sm:text-5xl"}>
                                {room.code}
                            </h1>

                            <p className={game ? "hidden" : "mt-3 text-sm text-muted"}>
                                {room.players.length}/4 players
                                <span className="mx-2 text-felt-700">
                                    |
                                </span>
                                {game
                                    ? "Game in progress"
                                    : "Waiting for players"}
                            </p>
                        </div>

                        <div className={game ? "flex gap-2 [&>button]:px-3 [&>button]:py-1.5 [&>button]:text-xs" : "flex gap-3"}>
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

                    {game ? (
    <GameTable
        state={roomState!}
        callouts={callouts}
        busy={busy || status !== "connected"}
        onBid={submitBid}
        onPlayCard={playCard}
        onAnnounce={declareAnnouncement}
        onNextDeal={nextDeal}
        onDropRemaining={dropRemaining}
        onCutDeck={cutDeck}
    />
) : (
    <section className="mx-auto max-w-2xl rounded-2xl border border-felt-700 bg-felt-800 p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between">
            <h2 className="text-xl font-bold">
                Room lobby
            </h2>

            <span className="rounded-full bg-felt-700 px-3 py-1 text-xs text-muted">
                {room.players.length}/4 players
            </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
            {seats.map((seat) => {
                const player = room.players.find(
                    (p) => p.seat === seat
                );

                const isYou =
                    roomState?.yourSeat === seat;

                return (
                    <div
                        key={seat}
                        className={`min-h-32 rounded-xl border p-4 ${
                            isYou
                                ? "border-gold-500/60 bg-gold-500/5"
                                : "border-felt-700 bg-felt-900"
                        }`}
                    >
                        <div className="mb-3 flex items-center justify-between">
                            <span className="text-xs font-bold uppercase text-gold-500">
                                {seat}
                            </span>

                            {isYou && (
                                <span className="text-xs text-gold-400">
                                    YOU
                                </span>
                            )}
                        </div>

                        {player ? (
                            <>
                                <p className="font-semibold">
                                    {player.displayName}
                                </p>

                                <p className="mt-2 text-xs text-muted">
                                    {player.isHost ? "Host · " : ""}
                                    {player.isConnected
                                        ? "Online"
                                        : "Disconnected"}
                                </p>
                            </>
                        ) : (
                            <p className="text-sm text-muted">
                                Waiting for player...
                            </p>
                        )}
                    </div>
                );
            })}
        </div>

        <button
            type="button"
            disabled={!canStart}
            onClick={startGame}
            className="mt-7 w-full cursor-pointer rounded-xl bg-gold-500 px-6 py-3.5 font-bold text-felt-950 transition hover:bg-gold-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
            Start game
        </button>

        <p className="mt-3 text-center text-xs text-muted">
            The host can start when four players are connected.
        </p>
    </section>
)}
                </section>
            )}
        </div>
    </main>
);

}

export default App;
