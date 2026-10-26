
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
    RoomSnapshot,
    RoomSyncSnapshot
} from "./types/game";

import {
    clearSession,
    loadSession,
    saveSession
} from "./services/session";

import "./App.css";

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

    const isHost =
        room?.players.some(
            player =>
                player.isHost &&
                player.seat === game?.yourSeat
        ) ?? false;

    // Before a game starts, identify the host using the
    // saved host session and an explicit server-side flag.
    // For now, find host ownership in the room lobby by
    // matching the display name supplied at creation.
    const isLobbyHost =
        room?.players.some(
            player =>
                player.isHost &&
                player.displayName === displayName.trim()
        ) ?? false;

    const canStart =
        room !== undefined &&
        !game &&
        room.canStart &&
        isLobbyHost &&
        status === "connected" &&
        !busy;

    return (
        <main className="app-shell">
            <header className="app-header">
                <div className="brand">
                    <span className="brand-icon">♠</span>
                    <span>BelotRoom</span>
                </div>

                <div className={`connection-status ${status}`}>
                    <span className="status-dot" />
                    {status}
                </div>
            </header>

            {error && (
                <div className="error-message" role="alert">
                    {error}
                    <button onClick={() => setError(null)}>
                        ×
                    </button>
                </div>
            )}

            {!room ? (
                <section className="welcome">
                    <h1>Belot with your friends.</h1>
                    <p>
                        Create a private room, invite three friends,
                        and play together. No ads, no distractions.
                    </p>

                    <div className="entry-panel">
                        <label htmlFor="display-name">
                            Your name
                        </label>
                        <input
                            id="display-name"
                            maxLength={24}
                            value={displayName}
                            onChange={e =>
                                setDisplayName(e.target.value)
                            }
                            placeholder="Enter your name"
                        />

                        <button
                            className="primary-button"
                            disabled={busy || status !== "connected"}
                            onClick={createRoom}
                        >
                            Create room
                        </button>

                        <div className="separator">or join a room</div>

                        <label htmlFor="room-code">
                            Room code
                        </label>
                        <input
                            id="room-code"
                            maxLength={6}
                            value={roomCodeInput}
                            onChange={e =>
                                setRoomCodeInput(
                                    e.target.value.toUpperCase()
                                )
                            }
                            placeholder="ABC123"
                        />

                        <button
                            className="secondary-button"
                            disabled={busy || status !== "connected"}
                            onClick={joinRoom}
                        >
                            Join room
                        </button>
                    </div>
                </section>
            ) : (
                <section className="room-page">
                    <div className="room-heading">
                        <div>
                            <p className="eyebrow">PRIVATE ROOM</p>
                            <h1>{room.code}</h1>
                            <p>
                                {room.players.length}/4 players
                                {" · "}
                                {game ? "Game in progress" : "Waiting"}
                            </p>
                        </div>

                        <div className="room-actions">
                            <button
                                className="secondary-button"
                                onClick={() =>
                                    void navigator.clipboard.writeText(
                                        room.code
                                    )
                                }
                            >
                                Copy code
                            </button>

                            <button
                                className="danger-button"
                                onClick={leaveRoom}
                                disabled={busy || status !== "connected"}
                            >
                                Leave
                            </button>
                        </div>
                    </div>

                    <div className="room-layout">
                        <section className="players-panel">
                            <h2>Players</h2>

                            <div className="seat-grid">
                                {seats.map(seat => {
                                    const player = room.players.find(
                                        p => p.seat === seat
                                    );

                                    return (
                                        <div className="seat-card" key={seat}>
                                            <span className="seat-name">
                                                {seat}
                                            </span>

                                            {player ? (
                                                <>
                                                    <strong>
                                                        {player.displayName}
                                                    </strong>
                                                    <span
                                                        className={
                                                            player.isConnected
                                                                ? "online"
                                                                : "offline"
                                                        }
                                                    >
                                                        {player.isConnected
                                                            ? "Online"
                                                            : "Offline"}
                                                    </span>

                                                    {player.isHost && (
                                                        <span className="host-tag">
                                                            Host
                                                        </span>
                                                    )}
                                                </>
                                            ) : (
                                                <span className="empty-seat">
                                                    Waiting for player...
                                                </span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>

                            {!game && (
                                <div className="lobby-controls">
                                    <button
                                        className="primary-button"
                                        disabled={!canStart}
                                        onClick={startGame}
                                    >
                                        Start game
                                    </button>

                                    <p className="hint">
                                        Four connected players are required.
                                    </p>
                                </div>
                            )}
                        </section>

                        <section className="game-panel">
                            <h2>
                                {game ? "Your game" : "Game preview"}
                            </h2>

                            {!game ? (
                                <div className="empty-game">
                                    <span className="large-suit">♠</span>
                                    <h3>Ready for a match?</h3>
                                    <p>
                                        Invite your friends using the room code.
                                    </p>
                                </div>
                            ) : (
                                <>
                                    <div className="game-details">
                                        <div>
                                            <span>Your seat</span>
                                            <strong>{game.yourSeat}</strong>
                                        </div>
                                        <div>
                                            <span>Phase</span>
                                            <strong>{game.phase}</strong>
                                        </div>
                                        <div>
                                            <span>Dealer</span>
                                            <strong>{game.dealerSeat}</strong>
                                        </div>
                                        <div>
                                            <span>Current turn</span>
                                            <strong>
                                                {game.currentPlayerSeat}
                                            </strong>
                                        </div>
                                        <div>
                                            <span>Contract</span>
                                            <strong>
                                                {bidding?.contract ??
                                                    bidding?.highestBid ??
                                                    "Not selected"}
                                            </strong>
                                        </div>
                                    </div>

                                    <h3>Your hand ({game.yourHand.length})</h3>

                                    <div className="hand">
                                        {game.yourHand.map(card => (
                                            <div
                                                key={`${card.suit}-${card.rank}`}
                                                className={`playing-card ${
                                                    card.suit === "Hearts" ||
                                                    card.suit === "Diamonds"
                                                        ? "red-card"
                                                        : ""
                                                }`}
                                            >
                                                <span>
                                                    {rankSymbols[card.rank] ??
                                                        card.rank}
                                                </span>
                                                <span>
                                                    {suitSymbols[card.suit] ??
                                                        card.suit}
                                                </span>
                                            </div>
                                        ))}
                                    </div>

                                    <p className="hint">
                                        The interactive bidding and playing
                                        controls are coming next.
                                    </p>
                                </>
                            )}
                        </section>
                    </div>
                </section>
            )}
        </main>
    );
}

export default App;
