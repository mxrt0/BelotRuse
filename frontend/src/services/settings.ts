import { useSyncExternalStore } from "react";
import { isAvatar, isColor } from "./appearance.ts";
import type { AvatarId, ColorId } from "./appearance.ts";
import { isCardBack, isFelt } from "./theme.ts";
import type { CardBackId, FeltId } from "./theme.ts";

export interface TableSettings {
    sound: boolean;
    vibration: boolean;
    ascending: boolean;
    // null until the player picks a look; the room then shows a seat default.
    avatar: AvatarId | null;
    color: ColorId | null;
    felt: FeltId;
    cardBack: CardBackId;
}

const storageKey = "belotruse.settings";
const defaults: TableSettings = { sound: true, vibration: true, ascending: false, avatar: null, color: null, felt: "green", cardBack: "blue" };
const listeners = new Set<() => void>();

export function parseSettings(raw: string | null): TableSettings {
    try {
        const stored: unknown = JSON.parse(raw ?? "{}");
        if (!stored || typeof stored !== "object") return defaults;
        const values = stored as Record<string, unknown>;
        const pick = (key: "sound" | "vibration" | "ascending") =>
            typeof values[key] === "boolean" ? values[key] as boolean : defaults[key];
        return {
            sound: pick("sound"), vibration: pick("vibration"), ascending: pick("ascending"),
            avatar: isAvatar(values.avatar) ? values.avatar : null,
            color: isColor(values.color) ? values.color : null,
            felt: isFelt(values.felt) ? values.felt : defaults.felt,
            cardBack: isCardBack(values.cardBack) ? values.cardBack : defaults.cardBack
        };
    } catch {
        return defaults;
    }
}

function load(): TableSettings {
    try {
        return parseSettings(globalThis.localStorage?.getItem(storageKey) ?? null);
    } catch {
        return defaults;
    }
}

let current = load();

export function getSettings(): TableSettings {
    return current;
}

export function updateSettings(change: Partial<TableSettings>): void {
    current = { ...current, ...change };
    try {
        globalThis.localStorage?.setItem(storageKey, JSON.stringify(current));
    } catch {
        // Settings still apply for this page when storage is blocked.
    }
    listeners.forEach(listener => listener());
}

export function subscribeSettings(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

export function useSettings(): TableSettings {
    return useSyncExternalStore(subscribeSettings, getSettings, getSettings);
}

/** True when an account has never saved settings, so the local ones should be uploaded instead. */
export function isBlankRemote(remote: unknown): boolean {
    return !remote || typeof remote !== "object" || Object.keys(remote).length === 0;
}

/** Applies an account's saved settings over this browser's; unknown or invalid saved values are ignored. */
export function mergeSettings(local: TableSettings, remote: unknown): TableSettings {
    if (isBlankRemote(remote)) return local;
    const values = remote as Record<string, unknown>;
    const merged: Record<string, unknown> = { ...local };
    for (const key of Object.keys(local) as (keyof TableSettings)[]) {
        const value = values[key];
        if (value === undefined || value === null) continue;
        // parseSettings keeps a value only when it is valid for that key.
        if (parseSettings(JSON.stringify({ [key]: value }))[key] === value) merged[key] = value;
    }
    return merged as unknown as TableSettings;
}

/** The settings as the account stores them: unset choices are left out. */
export function toSavedSettings(settings: TableSettings): Partial<TableSettings> {
    return Object.fromEntries(Object.entries(settings).filter(([, value]) => value !== null)) as Partial<TableSettings>;
}
