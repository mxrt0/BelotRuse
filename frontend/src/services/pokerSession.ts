export interface PokerCredentials {
    code: string;
    token: string;
}

let current: PokerCredentials | null = null;
const key = "belotruse_poker_session";

export function loadPokerSession(): PokerCredentials | null {
    try {
        const value = sessionStorage.getItem(key);
        if (!value) return current;
        const parsed: unknown = JSON.parse(value);
        if (typeof parsed !== "object" || parsed === null ||
            !("code" in parsed) || typeof parsed.code !== "string" || !parsed.code ||
            !("token" in parsed) || typeof parsed.token !== "string" || !parsed.token) return null;
        current = { code: parsed.code, token: parsed.token };
        return current;
    } catch { return current; }
}

export function savePokerSession(value: PokerCredentials | null) {
    current = value;
    try {
        if (value) sessionStorage.setItem(key, JSON.stringify(value));
        else sessionStorage.removeItem(key);
    } catch { /* Preserve credentials in memory when browser storage is unavailable. */ }
}
