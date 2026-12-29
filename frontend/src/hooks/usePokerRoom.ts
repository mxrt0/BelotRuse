import { useCallback, useEffect, useRef, useState } from "react";
import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from "@microsoft/signalr";
import type { PokerSession, PokerSnapshot } from "../types/poker";
import { loadPokerSession, savePokerSession } from "../services/pokerSession";
import { retryDelay } from "../services/connection";
import { showPhotoOnSeat } from "../services/account";
import { pokerErrorText } from "../services/pokerText";
import { apiBase } from "../services/apiBase";
import { track } from "../services/monitoring";
import { labels } from "../services/uiText";
import { fromServer, t } from "../services/i18n";

function errorMessage(error: unknown) {
    const text = error instanceof Error ? error.message : String(error);
    return text.split("HubException:").at(-1)?.trim() ?? t("Нещо се обърка.");
}

/** Owns the poker hub connection: reconnects with backoff, restores the saved seat, and keeps the newest snapshot. */
export function usePokerRoom() {
    const connection = useRef<HubConnection | null>(null);
    const credentials = useRef(loadPokerSession());
    const version = useRef(-1);
    const [state, setState] = useState<PokerSnapshot | null>(null);
    const [connected, setConnected] = useState(false);
    const [restoring, setRestoring] = useState(() => !!loadPokerSession());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const accept = useCallback((snapshot: PokerSnapshot) => {
        if (snapshot.code !== credentials.current?.code || snapshot.version < version.current) return;
        version.current = snapshot.version;
        // The host started again without waiting for you: the seat is gone, so a reload has to watch too.
        if (snapshot.isSpectator && !credentials.current.spectator) {
            credentials.current = { code: snapshot.code, token: "", spectator: true };
            savePokerSession(credentials.current);
            setError(labels.startedWithoutYou);
        }
        setState(fromServer(snapshot));
    }, []);

    const forget = useCallback(() => {
        credentials.current = null;
        savePokerSession(null);
        version.current = -1;
        setState(null);
    }, []);

    useEffect(() => {
        let disposed = false;
        let retry: number | undefined;
        let attempts = 0;
        const hub = new HubConnectionBuilder().withUrl(`${apiBase}/hubs/poker`).configureLogging(LogLevel.Warning).build();
        connection.current = hub;
        const take = (snapshot: PokerSnapshot) => { if (!disposed) accept(snapshot); };
        hub.on("PokerChanged", take);
        const refreshOnReturn = () => {
            if (document.visibilityState === "visible" && hub.state === HubConnectionState.Connected && credentials.current)
                void hub.invoke<PokerSnapshot>("SyncRoom").then(take).catch(() => { /* Reconnection handles a closed transport. */ });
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
                const saved = credentials.current;
                if (saved) {
                    try {
                        if (saved.spectator) take(await hub.invoke<PokerSnapshot>("Spectate", saved.code));
                        else {
                            const restored = await hub.invoke<PokerSession>("RejoinRoom", saved.code, saved.token);
                            take(restored.snapshot);
                            showPhotoOnSeat(hub);
                        }
                    } catch (failure) {
                        if (/Poker room not found|Invalid poker session/.test(errorMessage(failure))) {
                            forget();
                            setRestoring(false);
                            setError(pokerErrorText(errorMessage(failure)));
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
    }, [accept, forget]);

    /** Runs one action with the busy flag set and shows its error in Bulgarian. */
    async function run(action: (hub: HubConnection) => Promise<unknown>) {
        if (!connected || busy || !connection.current) return;
        setBusy(true);
        setError(null);
        try { await action(connection.current); }
        catch (failure) { setError(pokerErrorText(errorMessage(failure))); }
        finally { setBusy(false); }
    }

    /** Calls one hub method that changes the room; the change arrives as a PokerChanged snapshot. */
    const send = (method: string, ...args: unknown[]) => run(hub => hub.invoke(method, ...args));

    async function enter(method: "CreateRoom" | "JoinRoom", name: string, code: string, listing?: { isPublic: boolean; name: string }) {
        await run(async hub => {
            const session = method === "CreateRoom"
                ? await hub.invoke<PokerSession>(method, name)
                : await hub.invoke<PokerSession>(method, code, name);
            showPhotoOnSeat(hub);
            credentials.current = { code: session.snapshot.code, token: session.token };
            savePokerSession(credentials.current);
            version.current = session.snapshot.version;
            setState(fromServer(session.snapshot));
            if (method === "CreateRoom") track("room_created", { game: "poker" });
            // Rooms are created private; list it straight away if the creator asked for a public room.
            if (listing?.isPublic) {
                try { await hub.invoke("SetListing", true, listing.name.trim() || null); }
                catch (failure) { setError(pokerErrorText(errorMessage(failure))); }
            }
            accept(await hub.invoke<PokerSnapshot>("SyncRoom"));
        });
    }

    async function watch(code: string) {
        await run(async hub => {
            const snapshot = await hub.invoke<PokerSnapshot>("Spectate", code);
            credentials.current = { code: snapshot.code, token: "", spectator: true };
            savePokerSession(credentials.current);
            version.current = snapshot.version;
            setState(fromServer(snapshot));
            track("spectate_started", { game: "poker" });
        });
    }

    const leave = () => run(async hub => {
        await hub.invoke("LeaveRoom");
        forget();
    });

    const getConnection = useCallback(() => connection.current, []);

    return { state, connected, restoring, busy, error, setError, getConnection, send, enter, watch, leave };
}
