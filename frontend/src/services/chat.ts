// The table chat: message shape, limits and how the panel groups messages. Kept free of React and SignalR
// so tests/chat.test.mjs can check it. Mirrors Rooms/TableChat.cs.
import { locale, t } from "./i18n.ts";

export const chatMaxLength = 200;
export const chatLogSize = 50;
/** A new run of messages shows its time again after this long. */
export const chatTimeGap = 5 * 60_000;

export interface ChatMessage { id: number; seat: string; name: string; text: string; sentUtc: string }

/** A line the client writes itself from snapshot changes: someone sat down, left, a bot took a seat. */
export interface ChatNotice { kind: "notice"; key: string; text: string; at: number }

export interface ChatRun {
    kind: "run";
    key: string;
    seat: string;
    name: string;
    mine: boolean;
    /** Set on the first run after a gap of more than five minutes (and on the very first). */
    time: number | null;
    messages: ChatMessage[];
}

export type ChatItem = ChatRun | ChatNotice;

/**
 * Groups messages by sender, in order, with notices between them. A sender's name shows once per run;
 * the time shows only when more than five minutes passed since the previous line.
 */
export function groupChat(messages: readonly ChatMessage[], notices: readonly ChatNotice[], mySeat: string | null): ChatItem[] {
    const lines: (ChatMessage | ChatNotice)[] = [...messages, ...notices]
        .sort((a, b) => at(a) - at(b) || ("kind" in a ? 1 : 0) - ("kind" in b ? 1 : 0));
    const items: ChatItem[] = [];
    let previous: number | null = null;
    for (const line of lines) {
        const time = at(line);
        const gap = previous === null || time - previous > chatTimeGap;
        previous = time;
        if ("kind" in line) { items.push(line); continue; }
        const last = items[items.length - 1];
        if (!gap && last?.kind === "run" && last.seat === line.seat && last.name === line.name) {
            last.messages.push(line);
            continue;
        }
        items.push({ kind: "run", key: `m${line.id}`, seat: line.seat, name: line.name, mine: line.seat === mySeat,
            time: gap ? time : null, messages: [line] });
    }
    return items;
}

function at(line: ChatMessage | ChatNotice) {
    return "kind" in line ? line.at : Date.parse(line.sentUtc);
}

/** Adds a message once (a reconnect reloads the log), keeping the newest fifty in id order. */
export function mergeChat(current: readonly ChatMessage[], incoming: readonly ChatMessage[]): ChatMessage[] {
    const byId = new Map(current.map(message => [message.id, message]));
    for (const message of incoming) byId.set(message.id, message);
    return [...byId.values()].sort((a, b) => a.id - b.id).slice(-chatLogSize);
}

export interface SeatView { seat: string; name: string | null; isBot: boolean }

/** What changed at the table between two snapshots, as short lines for the chat. A missing seat is an empty one. */
export function seatNotices(before: readonly SeatView[], after: readonly SeatView[]): string[] {
    const lines: string[] = [];
    const seats = [...new Set([...before, ...after].map(item => item.seat))];
    const at = (list: readonly SeatView[], seat: string) => list.find(item => item.seat === seat) ?? { seat, name: null, isBot: false };
    for (const id of seats) {
        const old = at(before, id);
        const seat = at(after, id);
        if (old.name === seat.name && old.isBot === seat.isBot) continue;
        if (old.name && !old.isBot && seat.isBot) lines.push(t("{name} напусна. Бот зае мястото.", { name: old.name }));
        else if (old.name && !old.isBot && !seat.name) lines.push(t("{name} напусна масата.", { name: old.name }));
        else if (seat.name && !seat.isBot) lines.push(t("{name} седна на масата.", { name: seat.name }));
    }
    return lines;
}

/** "14:05", in the player's own time. */
export function chatTime(time: number): string {
    return new Date(time).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
}
