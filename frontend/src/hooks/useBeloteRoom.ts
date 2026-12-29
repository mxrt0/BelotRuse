import { useCallback, useEffect, useRef, useState } from "react";
import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from "@microsoft/signalr";
import type { ReportReason } from "../services/reports";
import type {
    DealReview, AvailableAnnouncement, CardDto, PlayerCallout, QuickQueueStatus, RoomChanged, RoomSession, RoomSyncSnapshot, VisibleCallout
} from "../types/game";
import { clearSession, loadSession, saveSession } from "../services/session";
import { getAccessToken, showPhotoOnSeat } from "../services/account";
import { clearMutes, isMuted, markBlocked, setBlockedSeats } from "../services/mutes";
import { addCallout, announcementKinds, calloutText } from "../services/callouts";
import type { TableReaction } from "../services/callouts";
import { localizedError } from "../services/localization";
import { isSessionRejected, retryDelay } from "../services/connection";
import { playAnnouncementSound, playBidSound, preloadVoiceClips, unlockAudio } from "../services/sound";
import { apiBase } from "../services/apiBase";
import { track } from "../services/monitoring";
import { defaultTableRules, ruleCalls } from "../services/ruleSets";
import type { NewRoom } from "../services/publicRooms";
import { leagueCodeOf } from "../services/leagues";
import { labels } from "../services/uiText";
import { fromServer, t } from "../services/i18n";

export type ConnectionStatus = "connecting" | "connected" | "reconnecting" | "disconnected";
export type LobbyMethod = "ChooseSeat" | "SetBot" | "RemovePlayer" | "SetBotLevel" | "FillWithBots" | "SetTurnTimer" | "SetRuleSet" | "SetHouseRule" | "SetListing";


/**
 * Owns the Belote hub connection: reconnects with backoff, restores the saved seat,
 * accepts only snapshots newer than the one shown, and exposes every table action.
 */
export function useBeloteRoom() {
    const connectionRef = useRef<HubConnection | null>(null);
    const roomCodeRef = useRef<string | null>(null);
    const versionRef = useRef(-1);
    const syncRunningRef = useRef(false);
    const syncPendingRef = useRef(false);
    const syncFailedRef = useRef(false);
    const shownSnapshotRef = useRef<RoomSyncSnapshot | null>(null);
    const redealTimerRef = useRef<number | null>(null);
    const pendingRedealRef = useRef<{ snapshot: RoomSyncSnapshot; receivedAt: number } | null>(null);

    const [status, setStatus] = useState<ConnectionStatus>("connecting");
    const [roomState, setRoomState] = useState<RoomSyncSnapshot | null>(null);
    const [resultsVisible, setResultsVisible] = useState(false);
    const [callouts, setCallouts] = useState<VisibleCallout[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Set while looking for a quick match; receivedAt lets the countdown run on the local clock.
    const [queue, setQueue] = useState<(QuickQueueStatus & { receivedAt: number; cup?: boolean; league?: boolean }) | null>(null);

    useEffect(() => () => {
        if (redealTimerRef.current !== null) window.clearTimeout(redealTimerRef.current);
    }, []);

    // Browsers only allow audio after a tap or key press on the page.
    useEffect(() => {
        document.addEventListener("pointerdown", unlockAudio);
        document.addEventListener("keydown", unlockAudio);
        return () => {
            document.removeEventListener("pointerdown", unlockAudio);
            document.removeEventListener("keydown", unlockAudio);
        };
    }, []);

    // Only at a table, so looking around the lobby doesn't download them.
    const atTable = roomState !== null;
    useEffect(() => { if (atTable) preloadVoiceClips(); }, [atTable]);

    const forgetRoom = useCallback(() => {
        clearMutes("belote", roomCodeRef.current);
        clearSession();
        roomCodeRef.current = null;
        versionRef.current = -1;
        setRoomState(null);
    }, []);

    const applySnapshot = useCallback((received: RoomSyncSnapshot) => {
        const snapshot = fromServer(received);
        // Ignore snapshots from an old room and responses older than the latest accepted state.
        if (snapshot.room.code !== roomCodeRef.current || snapshot.version < versionRef.current) return;
        const known = versionRef.current >= 0;
        versionRef.current = snapshot.version;
        if (!snapshot.isSpectator) setBlockedSeats("belote", snapshot.room.code, snapshot.mutedSeats ?? []);
        // The host started again without waiting for you: the seat is gone, so a reload has to watch too.
        else if (known && shownSnapshotRef.current?.room.code === snapshot.room.code && !shownSnapshotRef.current.isSpectator) {
            saveSession({ roomCode: snapshot.room.code, reconnectToken: "", spectator: true });
            setError(labels.startedWithoutYou);
        }

        const shown = shownSnapshotRef.current;
        const allPassed = shown?.room.code === snapshot.room.code &&
            shown.game?.phase === "Bidding" && snapshot.game?.phase === "Cutting";
        if (allPassed) {
            // Keep the final pass on screen for a moment before the redeal.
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
    }, []);

    const syncRoom = useCallback(async () => {
        const connection = connectionRef.current;
        if (!connection || !roomCodeRef.current || connection.state !== HubConnectionState.Connected) return;

        // Coalesce overlapping requests into one more round trip.
        syncPendingRef.current = true;
        if (syncRunningRef.current) return;
        syncRunningRef.current = true;
        try {
            while (syncPendingRef.current) {
                syncPendingRef.current = false;
                const snapshot = await connection.invoke<RoomSyncSnapshot>("SyncRoom");
                // Only accept a response from the active connection.
                if (connectionRef.current !== connection) return;
                applySnapshot(snapshot);
                // Clears only a failed sync: why an action was refused must stay readable.
                if (syncFailedRef.current) setError(null);
                syncFailedRef.current = false;
            }
        } catch (err) {
            syncFailedRef.current = true;
            setError(localizedError(err));
        } finally {
            syncRunningRef.current = false;
        }
    }, [applySnapshot]);

    useEffect(() => {
        let disposed = false;
        let retryTimer: number | undefined;
        let startAttempts = 0;
        const connection = new HubConnectionBuilder()
            .withUrl(`${apiBase}/hubs/belot`)
            .withAutomaticReconnect({ nextRetryDelayInMilliseconds: context => retryDelay(context.previousRetryCount) })
            .configureLogging(LogLevel.Warning)
            .build();
        connectionRef.current = connection;
        const calloutTimers = new Set<number>();

        connection.on("PlayerCalled", (call: PlayerCallout) => {
            if (disposed || call.roomCode !== roomCodeRef.current) return;
            const caller = shownSnapshotRef.current?.room.players.find(player => player.seat === call.seat);
            if (call.kind === "Reaction" && isMuted("belote", call.roomCode, call.seat, caller?.displayName)) return;
            if (call.kind === "Bid" || call.kind === "Pass" || call.kind === "Contra" || call.kind === "Recontra")
                playBidSound(call.kind, call.contract);
            else if (call.kind === "Sequence" || call.kind === "FourOfAKind" || call.kind === "Belote")
                playAnnouncementSound(call.kind, call.cardCount);
            const text = calloutText(call);
            if (!text) return;
            const id = crypto.randomUUID();
            setCallouts(previous => addCallout(previous,
                { id, roomCode: call.roomCode, seat: call.seat, kind: call.kind, contract: call.contract, version: call.version, reaction: call.reaction, text }));
            const timer = window.setTimeout(() => {
                calloutTimers.delete(timer);
                setCallouts(previous => previous.filter(item => item.id !== id));
            }, call.kind === "Reaction" ? 1800 : announcementKinds.includes(call.kind) ? 1600 : 850);
            calloutTimers.add(timer);
        });

        const restoreSession = async () => {
            const saved = loadSession();
            if (!saved) return true;
            roomCodeRef.current = saved.roomCode;
            versionRef.current = -1;
            try {
                const snapshot = saved.spectator
                    ? await connection.invoke<RoomSyncSnapshot>("Spectate", saved.roomCode)
                    : await connection.invoke<RoomSyncSnapshot>("RejoinRoom", saved.roomCode, saved.reconnectToken);
                if (!disposed) {
                    applySnapshot(snapshot);
                    if (!saved.spectator) showPhotoOnSeat(connection);
                }
                return true;
            } catch (err) {
                if (!disposed) {
                    if (!isSessionRejected(err)) throw err;
                    setError(t("Сесията не беше възстановена. {localizedError}", { localizedError: localizedError(err) }));
                    forgetRoom();
                }
                return false;
            }
        };

        connection.on("QueueChanged", (status: QuickQueueStatus) => {
            if (!disposed) setQueue(current => current && { ...status, receivedAt: performance.now() });
        });
        connection.on("MatchFound", (session: RoomSession) => {
            if (disposed) return;
            showPhotoOnSeat(connection);
            saveSession({ roomCode: session.room.code, reconnectToken: session.reconnectToken });
            roomCodeRef.current = session.room.code;
            versionRef.current = -1;
            setQueue(null);
            track("quick_match_found", { bots: session.room.players.filter(player => player.isBot).length });
            void syncRoom();
        });

        connection.on("RoomChanged", (update: RoomChanged) => {
            if (update.roomCode === roomCodeRef.current && update.version > versionRef.current) void syncRoom();
        });
        connection.on("RoomClosed", () => {
            setCallouts([]);
            forgetRoom();
            setError(t("Масата е затворена."));
        });
        connection.onreconnecting(() => {
            setCallouts([]);
            // The server drops a lost connection from the queue.
            setQueue(null);
            if (!disposed) setStatus("reconnecting");
        });
        connection.onreconnected(async () => {
            if (disposed) return;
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
            if (disposed) return;
            setStatus("disconnected");
            setError(t("Връзката прекъсна. Свързване…"));
            retryTimer = window.setTimeout(() => void start(), 3000);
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
                if (disposed) return;
                setStatus("disconnected");
                setError(localizedError(err));
                if (connection.state === HubConnectionState.Connected) await connection.stop();
                else retryTimer = window.setTimeout(() => void start(), retryDelay(startAttempts++));
            }
        };
        void start();

        return () => {
            disposed = true;
            window.clearTimeout(retryTimer);
            for (const timer of calloutTimers) window.clearTimeout(timer);
            if (connectionRef.current === connection) connectionRef.current = null;
            void connection.stop();
        };
    }, [applySnapshot, syncRoom, forgetRoom]);

    const invoke = useCallback(async <T,>(method: string, ...args: unknown[]): Promise<T> => {
        const connection = connectionRef.current;
        if (!connection || connection.state !== HubConnectionState.Connected) throw new Error(t("Няма връзка със сървъра."));
        return connection.invoke<T>(method, ...args);
    }, []);

    const getConnection = useCallback(() => connectionRef.current, []);
    const loadLastDeal = useCallback(() => invoke<DealReview | null>("GetLastDeal").then(fromServer), [invoke]);
    const setAppearance = useCallback((avatar: string, color: string) =>
        invoke("SetAppearance", avatar, color).catch(() => undefined), [invoke]);

    /** Runs one action with the busy flag set, shows its error, and syncs afterwards. Returns false if it failed or was skipped. */
    const perform = async (action: () => Promise<unknown>, { syncOnError = false, needsConnection = false } = {}) => {
        if (busy || (needsConnection && status !== "connected")) return false;
        setBusy(true);
        setError(null);
        try {
            await action();
            await syncRoom();
            return true;
        } catch (err) {
            setError(localizedError(err));
            if (syncOnError) await syncRoom();
            return false;
        } finally {
            setBusy(false);
        }
    };

    /** Takes the seat a create, join or quick match handed out. */
    const takeSeat = (session: RoomSession) => {
        showPhotoOnSeat(connectionRef.current);
        saveSession({ roomCode: session.room.code, reconnectToken: session.reconnectToken });
        roomCodeRef.current = session.room.code;
        versionRef.current = -1;
    };

    const createRoom = (name: string, listing: NewRoom) => perform(async () => {
        takeSeat(await invoke<RoomSession>("CreateRoom", name));
        track("room_created", { game: "belote" });
        // The picked rules go first, so a public table is listed with them.
        try { for (const [method, ...args] of ruleCalls(listing.rules ?? defaultTableRules)) await invoke(method, ...args); }
        catch (err) { setError(localizedError(err)); }
        // Rooms are created private; list it straight away if the creator asked for a public room.
        if (listing.isPublic) {
            try { await invoke("SetListing", true, listing.name.trim() || null); }
            catch (err) { setError(localizedError(err)); }
        }
    });

    /** A private table with three easy bots, started at once. */
    const playWithBots = (name: string) => perform(async () => {
        const session = await invoke<RoomSession>("CreateRoom", name);
        takeSeat(session);
        track("room_created", { game: "belote" });
        const mine = session.room.players[0].seat;
        await invoke("FillWithBots");
        for (const seat of ["South", "East", "North", "West"]) if (seat !== mine) await invoke("SetBotLevel", seat, "Easy");
        await invoke("StartGame");
    });

    const joinRoom = (code: string, name: string) => perform(async () => {
        takeSeat(await invoke<RoomSession>("JoinRoom", code, name));
    });

    const spectate = (code: string) => perform(async () => {
        roomCodeRef.current = code;
        versionRef.current = -1;
        try {
            const snapshot = await invoke<RoomSyncSnapshot>("Spectate", code);
            saveSession({ roomCode: snapshot.room.code, reconnectToken: "", spectator: true });
            roomCodeRef.current = snapshot.room.code;
            applySnapshot(snapshot);
            track("spectate_started", { game: "belote" });
        } catch (err) {
            roomCodeRef.current = null;
            throw err;
        }
    });

    const leaveRoom = () => perform(async () => {
        await invoke("LeaveRoom");
        forgetRoom();
    });

    /** Quick match; with cup set the open weekly cup, with a league code that league (signed-in players only). */
    const findMatch = (name: string, cup = false, league: string | null = null) => perform(async () => {
        const status = await (league ? invoke<QuickQueueStatus>("FindLeagueMatch", league, name, getAccessToken())
            : invoke<QuickQueueStatus>(cup ? "FindCupMatch" : "FindMatch", name, getAccessToken()));
        setQueue({ ...status, receivedAt: performance.now(), cup: cup && !league, league: !!league });
        if (!league) track(cup ? "cup_join" : "quick_match_started", cup ? { game: "belote" } : undefined);
    });

    const cancelMatch = () => perform(async () => {
        await invoke("CancelMatch");
        setQueue(null);
    });

    /** At the end of a quick match: leave the table and look for the next one under the same name (same cup or league). */
    const playQuickAgain = (name: string, cupId: string | null = null) => perform(async () => {
        await invoke("LeaveRoom");
        forgetRoom();
        const league = leagueCodeOf(cupId);
        const cup = !!cupId && !league;
        const status = await (league ? invoke<QuickQueueStatus>("FindLeagueMatch", league, name, getAccessToken())
            : invoke<QuickQueueStatus>(cup ? "FindCupMatch" : "FindMatch", name, getAccessToken()));
        setQueue({ ...status, receivedAt: performance.now(), cup, league: !!league });
    }).then(() => undefined);

    /** Blocks the signed-in player at a seat and hides their reactions straight away. */
    const block = (seat: string) => perform(async () => {
        await invoke("Block", seat);
        if (roomCodeRef.current) markBlocked("belote", roomCodeRef.current, seat);
        track("player_blocked", { game: "belote" });
    });

    /** Reports the signed-in player at a seat. Resolves false when the server refused (the error is shown). */
    const report = (seat: string, reason: ReportReason) => perform(async () => {
        await invoke("Report", seat, reason);
        track("player_reported", { game: "belote" });
    });

    return {
        status, roomState, error, setError, busy, callouts, resultsVisible, setResultsVisible,
        getConnection,
        createRoom, playWithBots, joinRoom, spectate, leaveRoom, queue, findMatch, cancelMatch, playQuickAgain, block, report,
        lobbyAction: (method: LobbyMethod, ...args: unknown[]) =>
            perform(() => invoke(method, ...args), { syncOnError: true, needsConnection: true }).then(() => undefined),
        startGame: () => perform(() => invoke("StartGame")),
        submitBid: (action: "Pass" | "Bid" | "Contra" | "Recontra", contract?: string) =>
            perform(() => invoke("SubmitBid", { action, contract: contract ?? null })).then(() => undefined),
        playCard: (card: CardDto, announceBelote: boolean, announcements: AvailableAnnouncement[] = []) =>
            perform(() => invoke("PlayCard", {
                suit: card.suit, rank: card.rank, announceBelote,
                announcements: announcements.map(({ kind, suit, startingRank, rank }) => ({ kind, suit, startingRank, rank }))
            }), { syncOnError: true }),
        cutDeck: (position: number) => perform(() => invoke("CutDeck", position), { syncOnError: true }),
        returnToLobby: () => perform(() => invoke("ReturnToLobby")).then(() => undefined),
        startWithout: () => perform(() => invoke("StartWithout"), { syncOnError: true }).then(() => undefined),
        rematch: () => perform(() => invoke("Rematch"), { syncOnError: true }).then(() => undefined),
        dropRemaining: () => perform(() => invoke("DropRemaining")).then(() => undefined),
        sendReaction: async (reaction: TableReaction) => { await invoke("SendReaction", reaction); },
        loadLastDeal,
        setAppearance
    };
}
