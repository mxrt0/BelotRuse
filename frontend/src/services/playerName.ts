import { useSyncExternalStore } from "react";
import { locale, t } from "./i18n.ts";

// A guest's name, asked for once and used at every table until the tab closes. Signed-in players use their profile's.
const key = "belotruse.guest-name";
// The same limits as the server (NameRules in the API), which decides; these only answer sooner.
export const nameMin = 3;
export const nameLimit = 16;
/** Days between two changes of an account's name. */
export const nameChangeDays = 30;
export const nameLength = t("Името трябва да е от {nameMin} до {nameLimit} знака.", { nameMin, nameLimit });
export const nameNotAllowed = t("Това име не е позволено. Избери друго.");

export function cleanName(name: string): string {
    return name.trim().replace(/\s+/g, " ").slice(0, nameLimit).trim();
}

function read(): string {
    try {
        // One from before the limits is asked for again.
        const saved = cleanName(sessionStorage.getItem(key) ?? "");
        return saved.length < nameMin ? "" : saved;
    } catch { return ""; }
}

/** When a name changed now can be changed again, or the date the server gave: "25 януари". */
export function nameChangeDate(next: Date | string): string {
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "Europe/Sofia" }).format(new Date(next));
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
