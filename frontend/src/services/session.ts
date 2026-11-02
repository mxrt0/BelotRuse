export interface SavedSession {
    roomCode: string;
    reconnectToken: string;
}

const STORAGE_KEY = "belotruse_session";
// Read existing sessions once so the rename preserves reconnection.
const LEGACY_STORAGE_KEY = "belotroom_session";

export function saveSession(session: SavedSession): void {
    sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(session)
    );
    sessionStorage.removeItem(LEGACY_STORAGE_KEY);
}

export function loadSession(): SavedSession | null {
    const value = sessionStorage.getItem(STORAGE_KEY) ??
        sessionStorage.getItem(LEGACY_STORAGE_KEY);

    if (!value) {
        return null;
    }

    try {
        const parsed: unknown = JSON.parse(value);

        if (
            typeof parsed !== "object" ||
            parsed === null ||
            !("roomCode" in parsed) ||
            !("reconnectToken" in parsed) ||
            typeof parsed.roomCode !== "string" ||
            typeof parsed.reconnectToken !== "string"
        ) {
            return null;
        }

        const session = {
            roomCode: parsed.roomCode,
            reconnectToken: parsed.reconnectToken
        };
        saveSession(session);
        return session;
    } catch {
        return null;
    }
}

export function clearSession(): void {
    sessionStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(LEGACY_STORAGE_KEY);
}
