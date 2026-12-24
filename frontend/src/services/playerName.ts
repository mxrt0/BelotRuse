import { useSyncExternalStore } from "react";

// A guest's name, asked for once and used at every table until the tab closes. Signed-in players use their profile's.
const key = "belotruse.guest-name";
export const nameLimit = 24;

export function cleanName(name: string): string {
    return name.trim().replace(/\s+/g, " ").slice(0, nameLimit).trim();
}

function read(): string {
    try { return cleanName(sessionStorage.getItem(key) ?? ""); } catch { return ""; }
}

let guestName = read();
// Asked on the first lobby of the session; whoever closes the question is asked again only when they sit down.
let asked = false;
const listeners = new Set<() => void>();

export function setGuestName(name: string) {
    guestName = cleanName(name);
    try {
        if (guestName) sessionStorage.setItem(key, guestName);
        else sessionStorage.removeItem(key);
    } catch { /* Blocked storage: the name lasts until the page reloads. */ }
    listeners.forEach(listener => listener());
}

/** True once per session: the first lobby asks a guest for their name upfront. */
export function firstAsk(): boolean {
    const first = !asked;
    asked = true;
    return first;
}

export function useGuestName(): string {
    return useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener); }, () => guestName);
}
