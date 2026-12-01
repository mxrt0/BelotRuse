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

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

export function useSettings(): TableSettings {
    return useSyncExternalStore(subscribe, getSettings, getSettings);
}
