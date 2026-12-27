import { useCallback, useEffect, useState } from "react";
import { useLatest } from "./useLatest";
import type { HubConnection } from "@microsoft/signalr";
import { chatMaxLength, mergeChat, seatNotices } from "../services/chat";
import type { ChatMessage, ChatNotice, SeatView } from "../services/chat";
import { serverText, t } from "../services/i18n";

const keepNotices = 20;

function hubMessage(error: unknown): string {
    const text = error instanceof Error ? error.message : String(error);
    return (text.includes("HubException:") && serverText(text.split("HubException:").at(-1)!.trim())) || t("Съобщението не беше изпратено.");
}

/**
 * The table chat for one room: loads the recent log on join or reconnect, listens for new lines, counts the
 * unread ones while the chat is closed and turns seat changes into short notices. Nothing here touches game state.
 */
export function useTableChat({ getConnection, connected, room, seats, open }: {
    getConnection: () => HubConnection | null;
    connected: boolean;
    /** The room code, or null away from a table. */
    room: string | null;
    seats: readonly SeatView[];
    open: boolean;
}) {
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [notices, setNotices] = useState<ChatNotice[]>([]);
    const [unread, setUnread] = useState(0);
    const [shownRoom, setShownRoom] = useState(room);
    const [seen, setSeen] = useState(() => JSON.stringify(seats));
    const openRef = useLatest(open);

    // A new table starts empty; work it out while rendering, not in an effect.
    if (room !== shownRoom) {
        setShownRoom(room);
        setMessages([]);
        setNotices([]);
        setUnread(0);
        setSeen(JSON.stringify(seats));
    } else {
        const key = JSON.stringify(seats);
        if (key !== seen) {
            setSeen(key);
            const lines = seatNotices(JSON.parse(seen) as SeatView[], seats);
            if (lines.length) setNotices(current => {
                const now = Date.now();
                return [...current, ...lines.map((text, index) => ({ kind: "notice" as const, key: `n${now}-${index}`, text, at: now }))].slice(-keepNotices);
            });
        }
    }
    if (open && unread) setUnread(0);

    useEffect(() => {
        const connection = getConnection();
        if (!connected || !room || !connection) return;
        let live = true;
        const onMessage = (message: ChatMessage) => {
            setMessages(current => mergeChat(current, [message]));
            if (!openRef.current) setUnread(count => count + 1);
        };
        connection.on("ChatMessage", onMessage);
        connection.invoke<ChatMessage[]>("GetChat")
            .then(log => { if (live) setMessages(current => mergeChat(current, log)); })
            .catch(() => { /* An older server or a room that just closed: the chat stays empty. */ });
        return () => { live = false; connection.off("ChatMessage", onMessage); };
    }, [getConnection, connected, room, openRef]);

    const send = useCallback(async (text: string): Promise<string | null> => {
        const connection = getConnection();
        const clean = text.trim();
        if (!clean) return null;
        if (clean.length > chatMaxLength) return t("Съобщението е до {chatMaxLength} знака.", { chatMaxLength });
        if (!connection) return t("Няма връзка със сървъра.");
        try {
            await connection.invoke("SendChat", clean);
            return null;
        } catch (error) {
            return hubMessage(error);
        }
    }, [getConnection]);

    return { messages, notices, unread, send };
}

/** Whether the chat is open: on wide screens it starts open as a column, on phones and tablets closed. */
export function useChatOpen() {
    const [open, setOpen] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 80rem)").matches);
    const toggle = useCallback(() => setOpen(current => !current), []);
    const close = useCallback(() => setOpen(false), []);
    return { open, toggle, close };
}
