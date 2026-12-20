import { useSyncExternalStore } from "react";
// SignalR is loaded only once a signed-in player starts the social connection, so guests never download it here.
import type { HubConnection } from "@microsoft/signalr";
import { apiBase } from "./apiBase.ts";
import { getAccessToken } from "./account.ts";
import { playTurnChime, vibrate } from "./sound.ts";
import type { FriendPerson, FriendPresence, FriendRequestResult, FriendsData, InviteResult, TableInvite } from "./friends.ts";
import { receiveMessage } from "./messages.ts";
import type { Conversation, DirectMessage } from "./messages.ts";

// Friends for signed-in players: the list comes from /api/friends, online status and invites from the
// social hub. Nothing here runs for guests or when the site has no accounts.

export interface SocialState {
    ready: boolean;
    data: FriendsData | null;
    /** False until the first list loads; null data then means it failed. */
    loaded: boolean;
    presence: Record<string, FriendPresence>;
    invites: TableInvite[];
    /** Friends you have messages with, newest first. */
    conversations: Conversation[];
    /** The friend whose conversation is open in this tab; their new messages are read at once. */
    openChat: string | null;
    /** The latest message from a friend while their conversation is closed, for a short card. */
    messageCard: DirectMessage | null;
}

const empty: SocialState = { ready: false, data: null, loaded: false, presence: {}, invites: [], conversations: [], openChat: null, messageCard: null };
const messageListeners = new Set<(message: DirectMessage) => void>();
let cardTimer: number | undefined;
let state: SocialState = empty;
const listeners = new Set<() => void>();
let connection: HubConnection | null = null;
// Bumped by stopSocial, so a SignalR load that finishes after sign-out opens nothing.
let generation = 0;
let starting = false;
// The SignalR enum value for a live connection, compared as a string so the library stays out of this chunk.
const connected = (hub: HubConnection | null): hub is HubConnection => hub?.state === ("Connected" as HubConnection["state"]);
let pollTimer: number | undefined;

function setState(change: Partial<SocialState>) {
    state = { ...state, ...change };
    listeners.forEach(listener => listener());
}

export function useSocial(): SocialState {
    return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => state, () => state);
}

async function api<T>(method: string, path = "", body?: unknown, base = "/api/friends"): Promise<{ status: number; data: T | null }> {
    const token = getAccessToken();
    if (!token) return { status: 401, data: null };
    const response = await fetch(`${apiBase}${base}${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined
    });
    const text = response.status === 204 ? "" : await response.text();
    try { return { status: response.status, data: text ? JSON.parse(text) as T : null }; }
    catch { return { status: response.status, data: null }; }
}

export async function refreshFriends(): Promise<void> {
    try {
        const { status, data } = await api<FriendsData>("GET");
        setState({ data: status === 200 ? data : state.data, loaded: true });
    } catch {
        setState({ loaded: true });
    }
}

async function refreshPresence(): Promise<void> {
    const hub = connection;
    if (!connected(hub)) return;
    try {
        const statuses = await hub.invoke<FriendPresence[]>("Statuses");
        setState({ presence: Object.fromEntries(statuses.map(status => [status.id, status])) });
    } catch { /* The next poll tries again. */ }
}

/** Sends a friend request by code or to someone you played with. Returns the outcome, or null when the server could not be reached. */
export async function requestFriend(target: { code: string } | { userId: string }): Promise<FriendRequestResult | null> {
    try {
        const { data } = await api<{ result: FriendRequestResult }>("POST", "", target);
        void refreshFriends();
        return data?.result ?? null;
    } catch {
        return null;
    }
}

export async function acceptFriend(id: string): Promise<boolean> {
    try {
        const { status } = await api("POST", `/${id}/accept`);
        await refreshFriends();
        void refreshPresence();
        return status === 204;
    } catch {
        return false;
    }
}

/** Removes a friend, declines their request or cancels yours. */
export async function removeFriend(id: string): Promise<boolean> {
    try {
        const { status } = await api("DELETE", `/${id}`);
        await refreshFriends();
        return status === 204;
    } catch {
        return false;
    }
}

/** The people you blocked, newest first; null when the list could not be loaded. */
export async function listBlocked(): Promise<FriendPerson[] | null> {
    try {
        const { status, data } = await api<FriendPerson[]>("GET", "", undefined, "/api/blocks");
        return status === 200 ? data ?? [] : null;
    } catch {
        return null;
    }
}

/** Blocks a player: ends any friendship or request, and keeps you apart in quick match. */
export async function blockPlayer(id: string): Promise<boolean> {
    try {
        const { status } = await api("POST", `/${id}`, undefined, "/api/blocks");
        await refreshFriends();
        return status === 204;
    } catch {
        return false;
    }
}

export async function unblockPlayer(id: string): Promise<boolean> {
    try {
        const { status } = await api("DELETE", `/${id}`, undefined, "/api/blocks");
        void refreshFriends();
        return status === 204;
    } catch {
        return false;
    }
}

export async function inviteFriend(id: string): Promise<InviteResult | null> {
    const hub = connection;
    if (!connected(hub)) return null;
    try { return await hub.invoke<InviteResult>("Invite", id); }
    catch { return null; }
}

/** Conversations with unread counts; only current friends appear. */
export async function refreshConversations(): Promise<void> {
    try {
        const { status, data } = await api<Conversation[]>("GET", "", undefined, "/api/messages");
        if (status === 200 && data) setState({ conversations: data });
    } catch { /* Kept as it was; the next message or visit refreshes it. */ }
}

/** A page of messages with a friend, oldest first; null when they are no longer a friend or the server is unreachable. */
export async function loadDirectMessages(friendId: string, before?: number): Promise<DirectMessage[] | null> {
    try {
        const { status, data } = await api<DirectMessage[]>("GET", `/${friendId}${before ? `?before=${before}` : ""}`, undefined, "/api/messages");
        return status === 200 ? data ?? [] : null;
    } catch {
        return null;
    }
}

export async function markDirectRead(friendId: string): Promise<void> {
    setState({ conversations: state.conversations.map(item => item.friendId === friendId ? { ...item, unread: 0 } : item) });
    try { await api("POST", `/${friendId}/read`, undefined, "/api/messages"); } catch { /* Read again next time it opens. */ }
}

/** Sends a message. Resolves to the stored message, or to the reason it was refused. */
export async function sendDirectMessage(friendId: string, text: string): Promise<{ message: DirectMessage } | { error: string }> {
    const hub = connection;
    if (!connected(hub)) return { error: "Няма връзка. Опитай отново след малко." };
    try {
        const message = await hub.invoke<DirectMessage>("SendMessage", friendId, text);
        setState({ conversations: receiveMessage(state.conversations, message, message.fromId, state.openChat) });
        return { message };
    } catch (error) {
        const text = error instanceof Error ? error.message : "";
        return { error: text.includes("HubException:") ? text.split("HubException:").at(-1)!.trim() : "Съобщението не беше изпратено." };
    }
}

/** The conversation sheet tells the store which friend is open, so their messages don't count as unread. */
export function setOpenChat(friendId: string | null) {
    setState({ openChat: friendId, messageCard: friendId && state.messageCard && fromFriend(state.messageCard) === friendId ? null : state.messageCard });
}

/** Live messages for an open conversation. */
export function onDirectMessage(listener: (message: DirectMessage) => void): () => void {
    messageListeners.add(listener);
    return () => { messageListeners.delete(listener); };
}

export function dismissMessageCard() {
    window.clearTimeout(cardTimer);
    setState({ messageCard: null });
}

// Your own message from another tab has your friend as the recipient; a friend's has them as the sender.
function fromFriend(message: DirectMessage): string {
    return state.data?.friends.some(friend => friend.id === message.fromId) ? message.fromId : message.toId;
}

function onMessage(message: DirectMessage) {
    const friendId = fromFriend(message);
    const mine = friendId !== message.fromId;
    setState({ conversations: receiveMessage(state.conversations, message, mine ? message.fromId : message.toId, state.openChat) });
    messageListeners.forEach(listener => listener(message));
    if (mine) return;
    if (state.openChat === friendId) { void markDirectRead(friendId); return; }
    window.clearTimeout(cardTimer);
    setState({ messageCard: message });
    cardTimer = window.setTimeout(() => setState({ messageCard: null }), 6000);
    vibrate([40]);
}

export function dismissInvite(invite: TableInvite) {
    setState({ invites: state.invites.filter(item => item !== invite) });
}

/** Connects once a player is signed in. Safe to call repeatedly. */
export function startSocial() {
    if (connection || starting) return;
    starting = true;
    const mine = ++generation;
    void import("@microsoft/signalr").then(signalr => {
        starting = false;
        if (mine === generation) open(signalr);
    }).catch(() => { starting = false; });
    void refreshFriends();
    // Seats change without the social hub hearing about it, so statuses are refreshed while the tab is open.
    pollTimer = window.setInterval(() => { if (document.visibilityState === "visible") void refreshPresence(); }, 20_000);
    // A tab coming back into view refreshes at once instead of showing statuses up to a poll old.
    document.addEventListener("visibilitychange", onVisible);
}

function open({ HubConnectionBuilder, LogLevel }: typeof import("@microsoft/signalr")) {
    const hub = new HubConnectionBuilder()
        .withUrl(`${apiBase}/hubs/social`)
        .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
        .configureLogging(LogLevel.Warning)
        .build();
    connection = hub;
    hub.on("PresenceChanged", (presence: FriendPresence) => setState({ presence: { ...state.presence, [presence.id]: presence } }));
    hub.on("FriendsChanged", () => { void refreshFriends(); void refreshPresence(); void refreshConversations(); });
    hub.on("DirectMessage", onMessage);
    hub.on("Invited", (invite: TableInvite) => {
        // One card per friend: a repeated invite replaces the older one.
        setState({ invites: [...state.invites.filter(item => item.fromId !== invite.fromId), invite].slice(-3) });
        playTurnChime();
        vibrate([60, 40, 60]);
    });
    const hello = async () => {
        const ready = await hub.invoke<boolean>("Hello", getAccessToken());
        if (connection !== hub) return;
        setState({ ready });
        if (ready) { void refreshPresence(); void refreshFriends(); void refreshConversations(); }
    };
    hub.onreconnected(() => void hello().catch(() => undefined));
    hub.onreconnecting(() => setState({ ready: false }));
    void hub.start().then(hello).catch(() => {
        if (connection === hub) setState({ ready: false });
    });
}

function onVisible() {
    if (document.visibilityState === "visible") void refreshPresence();
}

export function stopSocial() {
    generation++;
    window.clearTimeout(cardTimer);
    starting = false;
    window.clearInterval(pollTimer);
    document.removeEventListener("visibilitychange", onVisible);
    const hub = connection;
    connection = null;
    state = empty;
    listeners.forEach(listener => listener());
    void hub?.stop();
}
