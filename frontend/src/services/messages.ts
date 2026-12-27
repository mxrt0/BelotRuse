// Friend messages: shapes and limits shared by the social connection and the conversation sheet. Free of React
// and SignalR so tests/messages.test.mjs can check it. Mirrors Social/DirectMessages.cs.
import { locale, t } from "./i18n.ts";

export const messageMaxLength = 500;
export const messageRetentionDays = 30;

export interface DirectMessage { id: number; fromId: string; toId: string; text: string; sentUtc: string; read: boolean }
export interface Conversation { friendId: string; last: DirectMessage; unread: number }

/** Unread messages across every conversation, for the badge on Приятели. */
export function unreadTotal(conversations: readonly Conversation[]): number {
    return conversations.reduce((sum, conversation) => sum + conversation.unread, 0);
}

/** Adds messages once each (a page, a push, your own send), oldest first. */
export function mergeMessages(current: readonly DirectMessage[], incoming: readonly DirectMessage[]): DirectMessage[] {
    const byId = new Map(current.map(message => [message.id, message]));
    for (const message of incoming) byId.set(message.id, message);
    return [...byId.values()].sort((a, b) => a.id - b.id);
}

/**
 * A new message moves its conversation to the top. One from the friend counts as unread unless that
 * conversation is open; your own (from another tab) never does.
 */
export function receiveMessage(conversations: readonly Conversation[], message: DirectMessage, me: string | null, open: string | null): Conversation[] {
    const friendId = message.fromId === me ? message.toId : message.fromId;
    const current = conversations.find(conversation => conversation.friendId === friendId);
    const unread = (current?.unread ?? 0) + (message.fromId !== me && friendId !== open ? 1 : 0);
    return [{ friendId, last: message, unread }, ...conversations.filter(conversation => conversation.friendId !== friendId)];
}

/** "14:05" today, "вчера", or "12.03." for older messages. */
export function messageTime(sentUtc: string, now = new Date()): string {
    const sent = new Date(sentUtc);
    const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const days = Math.round((day(now) - day(sent)) / 86_400_000);
    if (days <= 0) return sent.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
    if (days === 1) return t("вчера");
    return `${String(sent.getDate()).padStart(2, "0")}.${String(sent.getMonth() + 1).padStart(2, "0")}.`;
}
