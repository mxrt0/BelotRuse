import { useCallback, useEffect, useRef, useState } from "react";
import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from "@microsoft/signalr";
import type { ReportReason } from "../services/reports";
import type { QuickQueueStatus } from "../types/game";
import type { SantaseReaction, SantaseSession, SantaseSnapshot } from "../types/santase";
import { loadSantaseSession, saveSantaseSession } from "../services/santaseSession";
import { retryDelay } from "../services/connection";
import { getAccessToken, saveDisplayName, showPhotoOnSeat } from "../services/account";
import { clearMutes, markBlocked, setBlockedSeats } from "../services/mutes";
import { localizedError } from "../services/localization";
import { apiBase } from "../services/apiBase";
import { track } from "../services/monitoring";
import { leagueCodeOf } from "../services/leagues";
import { useLatest } from "./useLatest";

function errorMessage(error: unknown) {
    const text = error instanceof Error ? error.message : String(error);
    return text.split("HubException:").at(-1)?.trim() ?? "Нещо се обърка.";
}

/**
 * Owns the Santase hub connection: reconnects with backoff, restores the saved seat, keeps the newest snapshot,
 * and runs quick match. Reactions are handed to the table through onReaction.
 */
export function useSantaseRoom(onReaction?: (reaction: SantaseReaction) => void) {
    const connection = useRef<HubConnection | null>(null);
    const credentials = useRef(loadSantaseSession());
    const version = useRef(-1);
    const reactionHandler = useLatest(onReaction);
    const [state, setState] = useState<SantaseSnapshot | null>(null);
    // performance.now() when the current snapshot arrived, so countdowns run on the local clock.
    const [receivedAt, setReceivedAt] = useState(0);
    const [queue, setQueue] = useState<(QuickQueueStatus & { receivedAt: number; cup?: boolean; league?: boolean }) | null>(null);
    const quickName = useRef("");
    const [connected, setConnected] = useState(false);
    const [restoring, setRestoring] = useState(() => !!loadSantaseSession());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const accept = useCallback((snapshot: SantaseSnapshot) => {
        if (snapshot.code !== credentials.current?.code || snapshot.version < version.current) return;
        version.current = snapshot.version;
        if (!snapshot.isSpectator) setBlockedSeats("santase", snapshot.code, snapshot.mutedSeats ?? []);
        setState(snapshot);
        setReceivedAt(performance.now());
    }, []);

    const seat = useCallback((session: SantaseSession) => {
        credentials.current = { code: session.snapshot.code, token: session.token };
        saveSantaseSession(credentials.current);
        version.current = -1;
        accept(session.snapshot);
    }, [accept]);

    const forget = useCallback(() => {
        clearMutes("santase", credentials.current?.code);
        credentials.current = null;
        saveSantaseSession(null);
        version.current = -1;
        setState(null);
    }, []);

    useEffect(() => {
        let disposed = false;
        let retry: number | undefined;
        let attempts = 0;
        const hub = new HubConnectionBuilder().withUrl(`${apiBase}/hubs/santase`).configureLogging(LogLevel.Warning).build();
        connection.current = hub;
        const take = (snapshot: SantaseSnapshot) => { if (!disposed) accept(snapshot); };
        hub.on("SantaseChanged", take);
        hub.on("Reaction", (reaction: SantaseReaction) => { if (!disposed) reactionHandler.current?.(reaction); });
        hub.on("QueueChanged", (status: QuickQueueStatus) => {
            if (!disposed) setQueue(current => current ? { ...status, receivedAt: performance.now() } : current);
        });
        hub.on("MatchFound", (session: SantaseSession) => {
            if (disposed) return;
            setQueue(null);
            seat(session);
            void saveDisplayName(quickName.current);
            showPhotoOnSeat(hub);
            track("quick_match_found", { game: "santase", bots: session.snapshot.players.filter(player => player.isBot).length });
        });
        const refreshOnReturn = () => {
            if (document.visibilityState === "visible" && hub.state === HubConnectionState.Connected && credentials.current)
                void hub.invoke<SantaseSnapshot>("SyncRoom").then(take).catch(() => { /* Reconnection handles a closed transport. */ });
        };
        document.addEventListener("visibilitychange", refreshOnReturn);
        function schedule() {
            if (disposed) return;
            window.clearTimeout(retry);
            retry = window.setTimeout(() => void start(), retryDelay(attempts++));
        }
        async function start() {
            try {
                if (disposed) return;
                if (hub.state === HubConnectionState.Disconnected) await hub.start();
                if (disposed) { await hub.stop(); return; }
                // A quick-match search does not survive a dropped connection; the player starts it again.
                setQueue(null);
                const saved = credentials.current;
                if (saved) {
                    try {
                        if (saved.spectator) take(await hub.invoke<SantaseSnapshot>("Spectate", saved.code));
                        else {
                            take((await hub.invoke<SantaseSession>("RejoinRoom", saved.code, saved.token)).snapshot);
                            showPhotoOnSeat(hub);
                        }
                    } catch (failure) {
                        const message = errorMessage(failure);
                        if (/не е намерена|невалидна/.test(message)) {
                            forget();
                            setRestoring(false);
                            setError(message);
                        } else throw failure;
                    }
                }
                attempts = 0;
                setRestoring(false);
                setConnected(true);
            } catch {
                if (disposed) return;
                setConnected(false);
                if (hub.state === HubConnectionState.Connected) await hub.stop();
                schedule();
            }
        }
        hub.onclose(() => { if (!disposed) { setConnected(false); schedule(); } });
        void start();
        return () => {
            disposed = true;
            document.removeEventListener("visibilitychange", refreshOnReturn);
            window.clearTimeout(retry);
            if (connection.current === hub) connection.current = null;
            void hub.stop();
        };
    }, [accept, forget, seat, reactionHandler]);

    /** Runs one action with the busy flag set and shows its error in Bulgarian. */
    async function run(action: (hub: HubConnection) => Promise<unknown>) {
        if (!connected || busy || !connection.current) return;
        setBusy(true);
        setError(null);
        try { await action(connection.current); }
        catch (failure) { setError(localizedError(errorMessage(failure))); }
        finally { setBusy(false); }
    }

    /** Calls one hub method that changes the room; the change arrives as a SantaseChanged snapshot. */
    const send = (method: string, ...args: unknown[]) => run(hub => hub.invoke(method, ...args));

    /** Plays without the busy guard, so a fast double tap can't lock the hand; the server rejects a second move. */
    async function act(kind: string, suit?: string, rank?: string) {
        const hub = connection.current;
        if (!connected || !hub) return;
        setError(null);
        try { await hub.invoke("Act", kind, suit ?? null, rank ?? null); }
        catch (failure) { setError(localizedError(errorMessage(failure))); }
    }

    async function enter(method: "CreateRoom" | "JoinRoom", name: string, code: string, listing?: { isPublic: boolean; name: string }) {
        await run(async hub => {
            const session = method === "CreateRoom"
                ? await hub.invoke<SantaseSession>(method, name)
                : await hub.invoke<SantaseSession>(method, code, name);
            void saveDisplayName(name);
            showPhotoOnSeat(hub);
            seat(session);
            if (method === "CreateRoom") track("room_created", { game: "santase" });
            // Rooms are created private; list it straight away if the creator asked for a public room.
            if (listing?.isPublic) {
                try { await hub.invoke("SetListing", true, listing.name.trim() || null); }
                catch (failure) { setError(localizedError(errorMessage(failure))); }
            }
        });
    }

    async function watch(code: string) {
        await run(async hub => {
            const snapshot = await hub.invoke<SantaseSnapshot>("Spectate", code);
            credentials.current = { code: snapshot.code, token: "", spectator: true };
            saveSantaseSession(credentials.current);
            version.current = -1;
            accept(snapshot);
            track("spectate_started", { game: "santase" });
        });
    }

    /** Quick match; with cup set the open weekly cup, with a league code that league (signed-in players only). */
    async function findMatch(name: string, cup = false, league: string | null = null) {
        await run(async hub => {
            quickName.current = name;
            const status = await (league ? hub.invoke<QuickQueueStatus>("FindLeagueMatch", league, name, getAccessToken())
                : hub.invoke<QuickQueueStatus>(cup ? "FindCupMatch" : "FindMatch", name, getAccessToken()));
            setQueue({ ...status, receivedAt: performance.now(), cup: cup && !league, league: !!league });
            if (!league) track(cup ? "cup_join" : "quick_match_started", { game: "santase" });
        });
    }

    const cancelMatch = () => run(async hub => {
        await hub.invoke("CancelMatch");
        setQueue(null);
    });

    const leave = () => run(async hub => {
        await hub.invoke("LeaveRoom");
        forget();
    });

    /** At the end of a quick match: leave the table and look for the next one under the same name. */
    async function nextQuickMatch(name: string, cupId: string | null = null) {
        await run(async hub => {
            await hub.invoke("LeaveRoom");
            forget();
            quickName.current = name;
            const league = leagueCodeOf(cupId);
            const cup = !!cupId && !league;
            const status = await (league ? hub.invoke<QuickQueueStatus>("FindLeagueMatch", league, name, getAccessToken())
                : hub.invoke<QuickQueueStatus>(cup ? "FindCupMatch" : "FindMatch", name, getAccessToken()));
            setQueue({ ...status, receivedAt: performance.now(), cup, league: !!league });
        });
    }

    const sendReaction = async (reaction: string) => {
        const hub = connection.current;
        if (!hub) throw new Error("Няма връзка.");
        await hub.invoke("SendReaction", reaction);
    };

    /** Blocks your signed-in opponent and hides their reactions straight away. */
    const block = (seat: number) => run(async hub => {
        await hub.invoke("Block", seat);
        if (credentials.current) markBlocked("santase", credentials.current.code, String(seat));
        track("player_blocked", { game: "santase" });
    });

    /** Reports your signed-in opponent. */
    const report = async (seat: number, reason: ReportReason) => {
        const hub = connection.current;
        if (!hub) return false;
        try {
            await hub.invoke("Report", seat, reason);
            track("player_reported", { game: "santase" });
            return true;
        } catch (failure) {
            setError(localizedError(errorMessage(failure)));
            return false;
        }
    };

    const getConnection = useCallback(() => connection.current, []);

    return {
        state, receivedAt, queue, connected, restoring, busy, error, setError, getConnection,
        send, act, enter, watch, leave, findMatch, cancelMatch, nextQuickMatch, sendReaction, block, report
    };
}
