export interface SavedSession {
    roomCode: string;
    reconnectToken: string;
    /** Spectators have no seat to reclaim; they watch the room again after a reload. */
    spectator?: boolean;
}

const STORAGE_KEY = "belotruse_session";
// Read existing sessions once so the rename preserves reconnection.
const LEGACY_STORAGE_KEY = "belotroom_session";
let memorySession: SavedSession | null = null;

export function saveSession(session: SavedSession): void {
    memorySession = session;
    try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        sessionStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
        // Keep reconnecting within this tab when browser storage is blocked.
    }
}

export function loadSession(): SavedSession | null {
    let value: string | null;
    try {
        value = sessionStorage.getItem(STORAGE_KEY) ?? sessionStorage.getItem(LEGACY_STORAGE_KEY);
    } catch {
        return memorySession;
    }

    if (!value) {
        return memorySession;
    }

    try {
        const parsed: unknown = JSON.parse(value);

        if (
            typeof parsed !== "object" ||
            parsed === null ||
            !("roomCode" in parsed) ||
            !("reconnectToken" in parsed) ||
            typeof parsed.roomCode !== "string" ||
            typeof parsed.reconnectToken !== "string" ||
            !parsed.roomCode.trim()
        ) {
            return null;
        }
        const spectator = "spectator" in parsed && parsed.spectator === true;
        if (!spectator && !parsed.reconnectToken.trim()) return null;

        const session: SavedSession = {
            roomCode: parsed.roomCode,
            reconnectToken: parsed.reconnectToken,
            ...(spectator ? { spectator } : {})
        };
        saveSession(session);
        return session;
    } catch {
        return null;
    }
}

export function clearSession(): void {
    memorySession = null;
    try {
        sessionStorage.removeItem(STORAGE_KEY);
        sessionStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
        // The in-memory credentials have still been cleared.
    }
}
