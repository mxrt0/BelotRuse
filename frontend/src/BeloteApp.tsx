
import AccountButton from "./components/AccountButton";
import { saveDisplayName, showPhotoOnSeat, useAccount } from "./services/account";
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
import MatchViewport from "./components/MatchViewport";
import LobbyTeams from "./components/LobbyTeams";
import TurnTimerPicker from "./components/TurnTimerPicker";
import PublicRooms from "./components/PublicRooms";
import RoomListing, { NewRoomVisibility } from "./components/RoomListing";
import { usePublicRooms } from "./services/usePublicRooms";
import { calloutText } from "./services/callouts";
import type { TableReaction } from "./services/callouts";
import { localizedError } from "./services/localization";
import { isSessionRejected, retryDelay } from "./services/connection";
import { inviteCode, inviteLink } from "./services/invite";
import { playAnnouncementSound, playBidSound, preloadVoiceClips, unlockAudio } from "./services/sound";
import SettingsMenu from "./components/SettingsMenu";
import ScoreSheet from "./components/ScoreSheet";
import AvatarPicker from "./components/AvatarPicker";
import { useSettings } from "./services/settings";
import type { CardDto } from "./types/game";

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "";

type ConnectionStatus =
    | "connecting"
    | "connected"
    | "reconnecting"
    | "disconnected";



function getErrorMessage(error: unknown): string {
    return localizedError(error);
}

function WatcherCount({ count }: { count: number }) {
    return <span title={`Зрители: ${count}`} aria-label={`Зрители: ${count}`}
        className="flex items-center gap-1 text-xs tabular-nums text-muted">
        <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2.5 10s2.7-5 7.5-5 7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5Z" /><circle cx="10" cy="10" r="2.2" />
        </svg>
        {count}
    </span>;
}

function BeloteApp({ onHome }: { onHome: () => void }) {
    const connectionRef = useRef<HubConnection | null>(null);
    const roomCodeRef = useRef<string | null>(null);
    const versionRef = useRef(-1);
    const syncRunningRef = useRef(false);
    const syncPendingRef = useRef(false);
    const shownSnapshotRef = useRef<RoomSyncSnapshot | null>(null);
    const redealTimerRef = useRef<number | null>(null);
    const pendingRedealRef = useRef<{ snapshot: RoomSyncSnapshot; receivedAt: number } | null>(null);

    useEffect(() => () => {
        if (redealTimerRef.current !== null) window.clearTimeout(redealTimerRef.current);
    }, []);

    const [status, setStatus] =
        useState<ConnectionStatus>("connecting");

    const [roomState, setRoomState] =
        useState<RoomSyncSnapshot | null>(null);
    const [resultsVisible, setResultsVisible] = useState(false);
    const [scoreSheetOpen, setScoreSheetOpen] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    const closePicker = useCallback(() => setPickerOpen(false), []);
    const { avatar, color } = useSettings();

    // Send the chosen look whenever we are in a room: after creating, joining or rejoining, and on each change.
    const roomCode = roomState?.room.code;
    useEffect(() => {
        if (!roomCode || status !== "connected" || !avatar || !color) return;
        const timer = window.setTimeout(() => {
            connectionRef.current?.invoke("SetAppearance", avatar, color).catch(() => undefined);
        }, 300);
        return () => window.clearTimeout(timer);
    }, [roomCode, status, avatar, color]);
    const openScoreSheet = useCallback(() => setScoreSheetOpen(true), []);
    const closeScoreSheet = useCallback(() => setScoreSheetOpen(false), []);

    const [displayName, setDisplayName] = useState("");
    const account = useAccount();
    // Signed-in players start with their saved name; whatever they type afterwards wins.
    const [accountName, setAccountName] = useState("");
    if (account.displayName !== accountName) {
        setAccountName(account.displayName);
        if (account.displayName && !displayName.trim()) setDisplayName(account.displayName);
    }
    const [callouts, setCallouts] = useState<VisibleCallout[]>([]);
    const [invitedCode] = useState(() => inviteCode(window.location.hash));
    const [roomCodeInput, setRoomCodeInput] = useState(invitedCode ?? "");
    const [createPublic, setCreatePublic] = useState(false);
    const [createName, setCreateName] = useState("");

    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [copyFeedback, setCopyFeedback] = useState({ code: "", count: 0 });

    // Browsers only allow audio after a tap or key press on the page.
    useEffect(() => {
        preloadVoiceClips();
        document.addEventListener("pointerdown", unlockAudio);
        document.addEventListener("keydown", unlockAudio);
        return () => {
            document.removeEventListener("pointerdown", unlockAudio);
            document.removeEventListener("keydown", unlockAudio);
        };
    }, []);

    useEffect(() => {
        if (!copyFeedback.code) return;
        const timer = window.setTimeout(() => setCopyFeedback(value => ({ ...value, code: "" })), 1600);
        return () => window.clearTimeout(timer);
    }, [copyFeedback]);

    async function shareInvite(code: string) {
        const url = inviteLink(code, window.location);
        if (navigator.share) {
            try {
                await navigator.share({ title: "BelotRuse", text: `Ела да играем белот! Стая ${code}`, url });
                return;
            } catch (err) {
                if (err instanceof DOMException && err.name === "AbortError") return;
            }
        }
        try {
            await navigator.clipboard.writeText(url);
            setCopyFeedback(value => ({ code: `link:${code}`, count: value.count + 1 }));
        } catch {
            setError("Връзката не беше копирана. Изпратете кода на стаята.");
        }
    }

    async function copyRoomCode(code: string) {
        try {
            await navigator.clipboard.writeText(code);
            setCopyFeedback(value => ({ code, count: value.count + 1 }));
        } catch {
            setError("Кодът не беше копиран. Копирайте го ръчно.");
        }
    }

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

        const shown = shownSnapshotRef.current;
        const allPassed = shown?.room.code === snapshot.room.code &&
            shown.game?.phase === "Bidding" && snapshot.game?.phase === "Cutting";
        if (allPassed) {
            pendingRedealRef.current = { snapshot, receivedAt: performance.now() };
            if (redealTimerRef.current === null) {
                const pause = Date.parse(snapshot.game!.actionStartsUtc ?? "") - Date.parse(snapshot.game!.serverTimeUtc);
                const held = { ...shown, legalActions: null,
                    game: { ...shown.game!, actionDeadlineUtc: null },
                    bidding: shown.bidding ? { ...shown.bidding, lastActions: {
                        ...shown.bidding.lastActions,
                        [shown.game!.currentPlayerSeat]: { kind: "Pass", contract: null }
                    } } : null };
                setRoomState(held);
                redealTimerRef.current = window.setTimeout(() => {
                    redealTimerRef.current = null;
                    const pending = pendingRedealRef.current;
                    pendingRedealRef.current = null;
                    if (!pending || pending.snapshot.room.code !== roomCodeRef.current) return;
                    const next = { ...pending.snapshot, game: pending.snapshot.game ? {
                        ...pending.snapshot.game,
                        serverTimeUtc: new Date(Date.parse(pending.snapshot.game.serverTimeUtc) +
                            performance.now() - pending.receivedAt).toISOString()
                    } : null };
                    shownSnapshotRef.current = next;
                    setRoomState(next);
                }, Number.isFinite(pause) ? Math.max(0, pause) : 1500);
            }
            return;
        }
        if (redealTimerRef.current !== null) {
            window.clearTimeout(redealTimerRef.current);
            redealTimerRef.current = null;
            pendingRedealRef.current = null;
        }
        if (shown?.game && (!snapshot.game || (shown.matchScore?.matchWinner && !snapshot.matchScore?.matchWinner))) {
            setCallouts([]);
            setResultsVisible(false);
        }
        shownSnapshotRef.current = snapshot;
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

        let retryTimer: number | undefined;
        let startAttempts = 0;
        const connection = new HubConnectionBuilder()
            .withUrl(`${API_URL}/hubs/belot`)
            .withAutomaticReconnect({
                nextRetryDelayInMilliseconds: context =>
                    retryDelay(context.previousRetryCount)
            })
            .configureLogging(LogLevel.Warning)
            .build();

        connectionRef.current = connection;
        const calloutTimers = new Set<number>();

        connection.on("PlayerCalled", (call: PlayerCallout) => {
            if (disposed || call.roomCode !== roomCodeRef.current) return;
            if (call.kind === "Bid" || call.kind === "Pass" || call.kind === "Contra" || call.kind === "Recontra")
                playBidSound(call.kind, call.contract);
            else if (call.kind === "Sequence" || call.kind === "FourOfAKind" || call.kind === "Belote")
                playAnnouncementSound(call.kind, call.cardCount);
            const text = calloutText(call);
            if (!text) return;
            const id = crypto.randomUUID();
            const announcementKinds = ["Sequence", "FourOfAKind", "Belote"];
            setCallouts(previous => [
                ...previous.filter(item => item.seat !== call.seat || item.roomCode !== call.roomCode ||
                    (item.kind === "Reaction") !== (call.kind === "Reaction") ||
                    (announcementKinds.includes(call.kind) && announcementKinds.includes(item.kind))),
                { id, roomCode: call.roomCode, seat: call.seat, kind: call.kind, contract: call.contract, version: call.version, reaction: call.reaction, text }
            ].slice(-12));
            const timer = window.setTimeout(() => {
                calloutTimers.delete(timer);
                setCallouts(previous => previous.filter(item => item.id !== id));
            }, call.kind === "Reaction" ? 1800 : announcementKinds.includes(call.kind) ? 1600 : 850);
            calloutTimers.add(timer);
        });

        const restoreSession = async () => {
            const saved = loadSession();

            if (!saved) {
                return true;
            }

            roomCodeRef.current = saved.roomCode;
            versionRef.current = -1;

            try {
                const snapshot = saved.spectator
                    ? await connection.invoke<RoomSyncSnapshot>("Spectate", saved.roomCode)
                    : await connection.invoke<RoomSyncSnapshot>(
                        "RejoinRoom",
                        saved.roomCode,
                        saved.reconnectToken
                    );

                if (!disposed) {
                    applySnapshot(snapshot);
                    if (!saved.spectator) showPhotoOnSeat(connection);
                }
                return true;
            } catch (err) {
                if (!disposed) {
                    if (!isSessionRejected(err)) {
                        throw err;
                    }
                    setError(
                        `Сесията не беше възстановена. ${getErrorMessage(err)}`
                    );
                    clearSession();
                    roomCodeRef.current = null;
                    versionRef.current = -1;
                    setRoomState(null);
                }
                return false;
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
            setError("Стаята е затворена.");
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

            try {
                const restored = await restoreSession();
                await syncRoom();
                if (!disposed) {
                    setStatus("connected");
                    if (restored) setError(null);
                }
            } catch {
                await connection.stop();
            }
        });

        connection.onclose(() => {
            if (!disposed) {
                setStatus("disconnected");
                setError(
                    "Връзката прекъсна. Свързване…"
                );
                retryTimer = window.setTimeout(() => void start(), 3000);
            }
        });

        const start = async () => {
            try {
                await connection.start();

                if (disposed) {
                    await connection.stop();
                    return;
                }

                const restored = await restoreSession();
                startAttempts = 0;
                if (!disposed) {
                    setStatus("connected");
                    if (restored) setError(null);
                }
            } catch (err) {
                if (!disposed) {
                    setStatus("disconnected");
                    setError(getErrorMessage(err));
                    if (connection.state === HubConnectionState.Connected) {
                        await connection.stop();
                    } else {
                        const delay = retryDelay(startAttempts++);
                        retryTimer = window.setTimeout(() => void start(), delay);
                    }
                }
            }
        };

        void start();

        return () => {
            disposed = true;
            window.clearTimeout(retryTimer);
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
            throw new Error("Няма връзка със сървъра.");
        }

        return connection.invoke<T>(method, ...args);
    };

    const sendReaction = async (reaction: TableReaction) => {
        await invoke("SendReaction", reaction);
    };

    const createRoom = async () => {
        if (!displayName.trim()) {
            setError("Въведете име.");
            return;
        }

        setBusy(true);
        setError(null);

        try {
            const session = await invoke<RoomSession>(
                "CreateRoom",
                displayName.trim()
            );

            void saveDisplayName(displayName);
            showPhotoOnSeat(connectionRef.current);
            saveSession({
                roomCode: session.room.code,
                reconnectToken: session.reconnectToken
            });

            roomCodeRef.current = session.room.code;
            versionRef.current = -1;

            // Rooms are created private; list it straight away if the creator asked for a public room.
            if (createPublic) {
                try { await invoke("SetListing", true, createName.trim() || null); }
                catch (err) { setError(getErrorMessage(err)); }
            }

            await syncRoom();
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const joinRoom = async (listedCode?: string) => {
        const code = (listedCode ?? roomCodeInput).trim().toUpperCase();
        if (!displayName.trim() || !code) {
            setError("Въведете име и код на стаята.");
            return;
        }

        setBusy(true);
        setError(null);

        try {
            const session = await invoke<RoomSession>(
                "JoinRoom",
                code,
                displayName.trim()
            );

            void saveDisplayName(displayName);
            showPhotoOnSeat(connectionRef.current);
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

    const spectate = async (listedCode?: string) => {
        const code = (listedCode ?? roomCodeInput).trim().toUpperCase();
        if (!code) {
            setError("Въведете код на стаята.");
            return;
        }
        setBusy(true);
        setError(null);
        try {
            roomCodeRef.current = code;
            versionRef.current = -1;
            const snapshot = await invoke<RoomSyncSnapshot>("Spectate", code);
            saveSession({ roomCode: snapshot.room.code, reconnectToken: "", spectator: true });
            roomCodeRef.current = snapshot.room.code;
            applySnapshot(snapshot);
        } catch (err) {
            roomCodeRef.current = null;
            setError(getErrorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const lobbyAction = async (method: "ChooseSeat" | "SetBot" | "SetBotLevel" | "FillWithBots" | "SetTurnTimer" | "SetListing", ...args: unknown[]) => {
        if (busy || status !== "connected") return;
        setBusy(true);
        setError(null);
        try {
            await invoke(method, ...args);
            await syncRoom();
        } catch (err) {
            setError(getErrorMessage(err));
            await syncRoom();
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
    announceBelote: boolean,
    announcements: AvailableAnnouncement[] = []
): Promise<boolean> => {
    if (busy) return false;

    setBusy(true);
    setError(null);

    try {
        await invoke("PlayCard", {
            suit: card.suit,
            rank: card.rank,
            announceBelote,
            announcements: announcements.map(({ kind, suit, startingRank, rank }) => ({ kind, suit, startingRank, rank }))
        });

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

const returnToLobby = async (): Promise<void> => {
    if (busy) return;

    setBusy(true);
    setError(null);
    try {
        await invoke("ReturnToLobby");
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
    const getConnection = useCallback(() => connectionRef.current, []);
    const publicRooms = usePublicRooms(getConnection, !room && status === "connected");
    const spectating = !!roomState?.isSpectator;
    const me = spectating ? undefined : room?.players.find(player => player.seat === roomState?.yourSeat);
    const game = roomState?.game;
    // Identify the host by the seat in the server snapshot.
    const isLobbyHost = me?.isHost ?? false;
    const watchers = room?.spectatorCount ?? 0;

    const canStart =
        room !== undefined &&
        !game &&
        room.canStart &&
        isLobbyHost &&
        status === "connected" &&
        !busy;

return (
    <main className={`${game ? "fixed inset-x-0 top-0 h-dvh overflow-clip" : "min-h-screen"} bg-[#0b1413] text-[#f6f4eb] selection:bg-amber-400/30`}>
        <div className="pointer-events-none fixed inset-x-0 top-0 h-112.5 bg-[radial-gradient(ellipse_at_top,#193d30_0%,transparent_70%)]" />

        <div className={`relative mx-auto ${game ? "flex h-full flex-col px-2 sm:px-4" : "max-w-7xl px-4 sm:px-7"}`}>
            {/* Header */}
            {!game && <header className="relative flex h-20 shrink-0 items-center justify-center border-b border-[#29463b]">
                {!room && <AccountButton className="absolute right-0" />}
                <div className="flex items-center gap-3">
                    <span className="text-4xl text-gold-500">♠</span>
                    <span className="text-2xl font-bold tracking-tight">
                        Belot<span className="text-gold-500">Ruse</span>
                    </span>
                </div>

            </header>}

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
                        aria-label="Затвори"
                    >
                        ×
                    </button>
                </div>
            )}

            {!room ? (
                /* Welcome screen */
                <section className="mx-auto flex max-w-lg flex-col items-center py-8 text-center sm:py-12">
                    <button type="button" onClick={onHome}
                        className="mb-8 inline-flex cursor-pointer items-center gap-2 self-start rounded-lg px-2 py-2 text-sm text-muted transition hover:bg-white/5 hover:text-white">
                        <span aria-hidden="true">←</span> Всички игри
                    </button>
                    <div className="mb-7 flex h-20 w-20 items-center justify-center rounded-2xl border border-gold-500/20 bg-gold-500/10 text-5xl text-gold-500">
                        ♠
                    </div>

                    <div className="mt-10 w-full rounded-2xl border border-felt-700 bg-felt-800 p-6 text-left shadow-2xl shadow-black/20 sm:p-8">
                        {invitedCode && <p className="mb-4 rounded-lg border border-gold-500/30 bg-gold-500/10 px-4 py-3 text-sm text-gold-400">
                            Поканени сте в стая <span className="font-mono font-bold tracking-widest">{invitedCode}</span>. Въведете име и влезте.
                        </p>}
                        <label
                            htmlFor="display-name"
                            className="mb-2 block text-sm font-medium text-slate-200"
                        >
                            Име
                        </label>

                        <input
                            id="display-name"
                            autoFocus={!!invitedCode}
                            maxLength={24}
                            value={displayName}
                            onChange={(e) =>
                                setDisplayName(e.target.value)
                            }
                            placeholder="Въведете име"
                            className="mb-5 w-full rounded-lg border border-felt-700 bg-felt-900 px-4 py-3 text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-gold-500"
                        />

                        <button
                            type="button"
                            disabled={busy || status !== "connected"}
                            onClick={createRoom}
                            className="w-full cursor-pointer rounded-lg bg-gold-500 px-5 py-3.5 font-bold text-felt-950 transition hover:bg-gold-400 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {busy ? "Изчакайте…" : "Създай стая"}
                        </button>
                        <NewRoomVisibility isPublic={createPublic} name={createName} onToggle={setCreatePublic} onName={setCreateName} />

                        <div className="my-7 h-px bg-felt-700" />
                        <PublicRooms rooms={publicRooms} hasName={!!displayName.trim()} busy={busy || status !== "connected"}
                            onJoin={code => void joinRoom(code)} onWatch={code => void spectate(code)} />

                        <div className="my-7 flex items-center gap-4">
                            <div className="h-px flex-1 bg-felt-700" />
                            <span className="text-xs text-muted">
                                ИЛИ ВЛЕЗ С КОД
                            </span>
                            <div className="h-px flex-1 bg-felt-700" />
                        </div>

                        <label
                            htmlFor="room-code"
                            className="mb-2 block text-sm font-medium text-slate-200"
                        >
                            Код на стаята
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

                        <div className="flex gap-2">
                            <button
                                type="button"
                                disabled={busy || status !== "connected"}
                                onClick={() => void joinRoom()}
                                className="flex-1 cursor-pointer rounded-lg border border-felt-700 bg-[#2a3d32] px-5 py-3.5 font-semibold text-slate-100 transition hover:bg-[#3b5444] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                Влез в стаята
                            </button>
                            <button type="button" disabled={busy || status !== "connected"} onClick={() => void spectate()}
                                title="Гледай играта, без да заемаш място"
                                className="cursor-pointer rounded-lg border border-felt-700 px-5 py-3.5 font-semibold text-slate-200 transition hover:border-gold-500/60 hover:text-white disabled:cursor-not-allowed disabled:opacity-50">
                                Гледай
                            </button>
                        </div>
                    </div>
                    <a href="#/belote/rules" className="mt-6 text-sm text-muted underline decoration-felt-700 underline-offset-4 transition hover:text-gold-400 hover:decoration-gold-500">
                        Не си сигурен в правилата? Научи ги тук
                    </a>
                </section>
            ) : (
                /* Room screen */
                <section className={game ? "flex min-h-0 flex-1 flex-col py-2" : "py-10 sm:py-14"}>
                    <div className={game ? "flex h-8 shrink-0 items-center justify-between gap-3 sm:mb-1 sm:h-9" : "mb-9 flex flex-col justify-between gap-5 sm:flex-row sm:items-center"}>
                        <div>

                            {game ? <div className="flex items-center gap-2">
                                <button type="button" onClick={() => void copyRoomCode(room.code)}
                                    aria-label={`Копирай кода на стаята ${room.code}`} title="Копирай кода на стаята"
                                    className="cursor-pointer rounded px-1 py-2 font-mono text-xs tracking-widest text-muted hover:bg-white/5 hover:text-white">
                                    {room.code}
                                </button>
                                {copyFeedback.code === room.code && <span key={copyFeedback.count} role="status" className="copy-feedback text-xs text-[#f5d99c]">Копирано ✓</span>}
                                {spectating && <span className="rounded-full bg-[#e5be78]/15 px-2 py-0.5 text-xs font-semibold text-[#f5d99c]">Зрител</span>}
                                {watchers > 0 && <WatcherCount count={watchers} />}
                                {isLobbyHost && <button type="button" disabled={busy || status !== "connected"}
                                    onClick={() => void lobbyAction("SetListing", !room.isPublic, room.roomName)}
                                    aria-label={room.isPublic ? "Публична стая. Направи я частна" : "Частна стая. Направи я публична"}
                                    title={room.isPublic ? "Публична: вижда се в списъка" : "Частна: само с код или покана"}
                                    className="grid size-8 cursor-pointer place-items-center rounded text-sm hover:bg-white/5 disabled:opacity-40">
                                    {room.isPublic ? "🌐" : "🔒"}
                                </button>}
                            </div> : <h1 className="font-mono text-4xl font-extrabold tracking-[0.15em] sm:text-5xl">{room.code}</h1>}
                        </div>

                        <div className="flex gap-3">
                            {!game && <button
                                type="button"
                                onClick={() => void copyRoomCode(room.code)}
                                className="flex-1 cursor-pointer rounded-lg border border-felt-700 bg-felt-800 px-5 py-3 text-sm font-semibold transition hover:bg-[#263d30] sm:flex-none"
                            >
                                {copyFeedback.code === room.code ? <span key={copyFeedback.count} role="status" className="copy-feedback">Копирано ✓</span> : "Копирай кода"}
                            </button>}

                            {!game && <button
                                type="button"
                                onClick={() => void shareInvite(room.code)}
                                className="flex-1 cursor-pointer rounded-lg border border-gold-500/40 bg-gold-500/10 px-5 py-3 text-sm font-semibold text-gold-400 transition hover:bg-gold-500/20 sm:flex-none"
                            >
                                {copyFeedback.code === `link:${room.code}` ? <span key={copyFeedback.count} role="status" className="copy-feedback">Връзката е копирана ✓</span> : "Покани"}
                            </button>}

                            {game && <button type="button" onClick={openScoreSheet} aria-label="Тефтер" title="Тефтер"
                                className="flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted transition hover:bg-white/5 hover:text-white">
                                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6Z" /><path d="M6 3v18M4 7h4M4 12h4M4 17h4M11 8h5M11 12h5M11 16h3" />
                                </svg>
                            </button>}

                            {game && <SettingsMenu />}

                            <button
                                type="button"
                                onClick={leaveRoom}
                                disabled={
                                    busy || status !== "connected"
                                }
                                aria-label={spectating ? "Спри да гледаш" : game ? "Напусни играта (бот ще заеме мястото ви)" : "Напусни стаята"}
                                title={spectating ? "Спри да гледаш" : game ? "Напусни играта (бот ще заеме мястото ви)" : "Напусни стаята"}
                                className={`cursor-pointer rounded-lg text-red-300 transition hover:bg-red-950/80 disabled:cursor-not-allowed disabled:opacity-50 ${game ? "flex size-9 items-center justify-center" : "flex-1 border border-red-900/50 bg-red-950/40 px-5 py-3 text-sm font-semibold sm:flex-none"}`}
                            >
                                {game ? <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 4H4v16h5m5-13 5 5-5 5M8 12h11" /></svg> : spectating ? "Спри да гледаш" : "Напусни стаята"}
                            </button>


                        </div>
                    </div>

                    {game ? (
    <>
    <MatchViewport results={game.phase === "Scoring" && resultsVisible}>
    <GameTable
        state={roomState!}
        callouts={callouts}
        busy={busy || status !== "connected"}
        onBid={submitBid}
        onPlayCard={playCard}
        onReturnToLobby={returnToLobby}
        onDropRemaining={dropRemaining}
        onCutDeck={cutDeck}
        onReaction={sendReaction}
        reactionsDisabled={status !== "connected"}
        onResultsVisible={setResultsVisible}
        onOpenScoreSheet={openScoreSheet}
    />
    </MatchViewport>
    {scoreSheetOpen && <ScoreSheet state={roomState!} onClose={closeScoreSheet}
        hideLatest={game.phase === "Scoring" && (!resultsVisible || !!roomState!.dropReveal)} />}
    </>
) : (
    <section className="mx-auto max-w-2xl rounded-2xl border border-felt-700 bg-felt-800 p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between">
            <h2 className="text-xl font-bold">
                Стая
            </h2>

            <span className="flex items-center gap-2">
                {watchers > 0 && <WatcherCount count={watchers} />}
                <span className="rounded-full bg-felt-700 px-3 py-1 text-xs text-muted">
                    {room.players.length}/4 играчи
                </span>
            </span>
        </div>

        {spectating && <p className="mb-5 rounded-lg border border-gold-500/30 bg-gold-500/10 px-4 py-3 text-sm text-gold-400">
            Гледате като зрител. Масата ще се покаже, щом играта започне.
        </p>}

        <LobbyTeams room={room} yourSeat={spectating ? "" : roomState!.yourSeat}
            busy={spectating || busy || status !== "connected"} isHost={isLobbyHost}
            onChooseSeat={seat => lobbyAction("ChooseSeat", seat)}
            onSetBot={(seat, enabled) => lobbyAction("SetBot", seat, enabled)}
            onSetBotLevel={(seat, level) => lobbyAction("SetBotLevel", seat, level)}
            onEditAppearance={() => setPickerOpen(true)} />

        {isLobbyHost && <p className="mt-3 text-center text-xs text-muted">Ботовете могат да заемат всяко свободно място.</p>}

        {isLobbyHost && room.players.length < 4 && <button type="button" disabled={busy || status !== "connected"}
            onClick={() => void lobbyAction("FillWithBots")}
            className="mt-4 min-h-11 w-full cursor-pointer rounded-xl border border-gold-500/50 px-4 py-2 text-sm font-semibold text-gold-400 transition hover:bg-gold-500/10 disabled:opacity-40">
            Запълни с ботове
        </button>}

        <TurnTimerPicker seconds={room.turnSeconds} isHost={isLobbyHost} busy={busy || status !== "connected"}
            onChange={seconds => void lobbyAction("SetTurnTimer", seconds)} />

        <RoomListing isPublic={room.isPublic} roomName={room.roomName} isHost={isLobbyHost}
            hostName={room.players.find(player => player.isHost)?.displayName ?? ""}
            busy={busy || status !== "connected"}
            onChange={(isPublic, name) => void lobbyAction("SetListing", isPublic, name)} />

        {!spectating && <button
            type="button"
            disabled={!canStart}
            onClick={startGame}
            className="mt-7 w-full cursor-pointer rounded-xl bg-gold-500 px-6 py-3.5 font-bold text-felt-950 transition hover:bg-gold-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
            Започни игра
        </button>}
    </section>
)}
                </section>
            )}
        </div>
        {pickerOpen && <AvatarPicker name={displayName.trim() || me?.displayName || ""} current={me} onClose={closePicker} />}
    </main>
);

}

export default BeloteApp;
