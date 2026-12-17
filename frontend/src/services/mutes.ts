import { useSyncExternalStore } from "react";

// Players whose reactions you hid, per table. Kept for the tab only; a seat is remembered with the name sitting
// there, so a mute never carries over to someone new in that seat. Players you blocked come from the server
// (their seats in each snapshot) and stay muted for as long as the block lasts.

export type MuteGame = "belote" | "santase";
export interface MutedPlayer { seat: string; name: string }
interface Entry { room: string; muted: MutedPlayer[]; blocked: string[] }

export const mutesKey = "belotruse_mutes";
const keepRooms = 5;

const memory = new Map<string, string>();
function storage(): Pick<Storage, "getItem" | "setItem"> {
    try { if (typeof sessionStorage !== "undefined") return sessionStorage; } catch { /* Blocked storage: keep mutes in memory. */ }
    return { getItem: key => memory.get(key) ?? null, setItem: (key, value) => { memory.set(key, value); } };
}

let cache: Entry[] | null = null;
const listeners = new Set<() => void>();

function entries(): Entry[] {
    if (cache) return cache;
    try {
        const parsed: unknown = JSON.parse(storage().getItem(mutesKey) ?? "[]");
        cache = Array.isArray(parsed) ? parsed.filter((entry): entry is Entry =>
            typeof entry?.room === "string" && Array.isArray(entry.muted) && Array.isArray(entry.blocked)) : [];
    } catch { cache = []; }
    return cache;
}

function save(next: Entry[]) {
    cache = next.slice(-keepRooms);
    try { storage().setItem(mutesKey, JSON.stringify(cache)); } catch { /* Kept in memory for this page. */ }
    listeners.forEach(listener => listener());
}

const roomKey = (game: MuteGame, code: string) => `${game}:${code}`;
const empty: Entry = { room: "", muted: [], blocked: [] };

function entry(game: MuteGame, code: string): Entry {
    return entries().find(item => item.room === roomKey(game, code)) ?? empty;
}

function update(game: MuteGame, code: string, change: (entry: Entry) => Entry) {
    const room = roomKey(game, code);
    const current = entries().find(item => item.room === room) ?? { room, muted: [], blocked: [] };
    save([...entries().filter(item => item.room !== room), change(current)]);
}

/** True when this seat's reactions are hidden: you muted the person sitting there, or you blocked them. */
export function isMuted(game: MuteGame, code: string | null | undefined, seat: string, name: string | undefined): boolean {
    if (!code) return false;
    const current = entry(game, code);
    return current.blocked.includes(seat) || current.muted.some(player => player.seat === seat && player.name === name);
}

export function isBlockedSeat(game: MuteGame, code: string | null | undefined, seat: string): boolean {
    return !!code && entry(game, code).blocked.includes(seat);
}

export function setMuted(game: MuteGame, code: string, seat: string, name: string, muted: boolean) {
    update(game, code, current => ({
        ...current,
        muted: [...current.muted.filter(player => player.seat !== seat), ...(muted ? [{ seat, name }] : [])]
    }));
}

/** Takes the seats the server says you blocked, from each new snapshot. */
export function setBlockedSeats(game: MuteGame, code: string, seats: readonly (string | number)[]) {
    const next = seats.map(String).sort();
    if (entry(game, code).blocked.join() === next.join()) return;
    update(game, code, current => ({ ...current, blocked: next }));
}

/** After blocking someone at the table: hide them at once, before the server's next snapshot. */
export function markBlocked(game: MuteGame, code: string, seat: string) {
    update(game, code, current => ({ ...current, blocked: [...new Set([...current.blocked, seat])].sort() }));
}

export function clearMutes(game: MuteGame, code: string | null | undefined) {
    if (!code || !entries().some(item => item.room === roomKey(game, code))) return;
    save(entries().filter(item => item.room !== roomKey(game, code)));
}

/** Re-renders when any mute changes; returns a version number to read the functions above against. */
export function useMutes(): number {
    return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
        () => version(), () => version());
}

let counter = 0;
let seen: Entry[] | null = null;
function version() {
    if (seen !== cache) { seen = cache; counter++; }
    return counter;
}
