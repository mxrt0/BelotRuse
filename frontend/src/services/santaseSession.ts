export interface SantaseCredentials {
    code: string;
    token: string;
    /** Spectators have no seat to reclaim; they watch the room again after a reload. */
    spectator?: boolean;
}

let current: SantaseCredentials | null = null;
const key = "belotruse_santase_session";

export function loadSantaseSession(): SantaseCredentials | null {
    try {
        const value = sessionStorage.getItem(key);
        if (!value) return current;
        const parsed: unknown = JSON.parse(value);
        if (typeof parsed !== "object" || parsed === null ||
            !("code" in parsed) || typeof parsed.code !== "string" || !parsed.code ||
            !("token" in parsed) || typeof parsed.token !== "string") return null;
        const spectator = "spectator" in parsed && parsed.spectator === true;
        if (!spectator && !parsed.token) return null;
        current = { code: parsed.code, token: parsed.token, ...(spectator ? { spectator } : {}) };
        return current;
    } catch { return current; }
}

export function saveSantaseSession(value: SantaseCredentials | null) {
    current = value;
    try {
        if (value) sessionStorage.setItem(key, JSON.stringify(value));
        else sessionStorage.removeItem(key);
    } catch { /* Preserve credentials in memory when browser storage is unavailable. */ }
}
