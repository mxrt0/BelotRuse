export interface SavedSession {
    roomCode: string;
    reconnectToken: string;
}

const STORAGE_KEY = "belotroom_session";

export function saveSession(session: SavedSession): void {
    sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(session)
    );
}

export function loadSession(): SavedSession | null {
    const value = sessionStorage.getItem(STORAGE_KEY);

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

        return {
            roomCode: parsed.roomCode,
            reconnectToken: parsed.reconnectToken
        };
    } catch {
        return null;
    }
}

export function clearSession(): void {
    sessionStorage.removeItem(STORAGE_KEY);
}