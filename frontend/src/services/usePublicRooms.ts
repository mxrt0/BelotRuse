import { useEffect, useState } from "react";
import { HubConnectionState, type HubConnection } from "@microsoft/signalr";
import { listRefreshMs, type PublicRoom } from "./publicRooms";
import { fromServer } from "./i18n";

// Polls the hub's public room list while the entry screen shows and the tab is visible.
// Returns null until the first answer arrives.
export function usePublicRooms(connection: () => HubConnection | null, enabled: boolean): PublicRoom[] | null {
    const [rooms, setRooms] = useState<PublicRoom[] | null>(null);

    useEffect(() => {
        if (!enabled) return;
        let cancelled = false;
        let timer: number | undefined;

        async function refresh() {
            window.clearTimeout(timer);
            const hub = connection();
            if (!document.hidden && hub?.state === HubConnectionState.Connected) {
                try {
                    const list = await hub.invoke<PublicRoom[]>("ListPublicRooms");
                    if (!cancelled) setRooms(fromServer(list));
                } catch {
                    // A dropped connection retries on the next tick.
                }
            }
            if (!cancelled) timer = window.setTimeout(() => void refresh(), listRefreshMs);
        }
        const refreshOnReturn = () => { if (!document.hidden) void refresh(); };

        void refresh();
        document.addEventListener("visibilitychange", refreshOnReturn);
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
            document.removeEventListener("visibilitychange", refreshOnReturn);
        };
    }, [connection, enabled]);

    return rooms;
}
