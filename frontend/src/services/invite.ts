import { t } from "./i18n.ts";
const codePattern = /^[A-HJ-NP-Z2-9]{6}$/;

// The route part of a hash such as "#/belote?room=ABC123" → "#/belote".
export function hashRoute(hash: string): string {
    return hash.split("?")[0];
}

// A valid room code from an invite hash, or null.
export function inviteCode(hash: string): string | null {
    const query = hash.split("?")[1];
    if (!query) return null;
    const code = new URLSearchParams(query).get("room")?.trim().toUpperCase() ?? "";
    return codePattern.test(code) ? code : null;
}

// "#/belote?quick" asks the Belote screen to start looking for a quick match.
export function wantsQuickMatch(hash: string): boolean {
    const query = hash.split("?")[1];
    return !!query && new URLSearchParams(query).has("quick");
}

// "#/belote?bots" (the end of the lesson) sits you at a new table with three easy bots.
export function wantsBots(hash: string): boolean {
    const query = hash.split("?")[1];
    return hashRoute(hash) === "#/belote" && !!query && new URLSearchParams(query).has("bots");
}

// "#/belote?cup" (the cups page's "Играй в турнира") starts looking for a cup game.
export function wantsCupMatch(hash: string): boolean {
    const query = hash.split("?")[1];
    return !!query && new URLSearchParams(query).has("cup");
}

// "#/belote?watch=ABC234" opens the room as a spectator (the friends page's "Наблюдавай").
export function watchCode(hash: string): string | null {
    const query = hash.split("?")[1];
    if (!query) return null;
    const code = new URLSearchParams(query).get("watch")?.trim().toUpperCase() ?? "";
    return codePattern.test(code) ? code : null;
}

// "#/belote?create" (the home page's "Създай маса") opens the game's create flow.
export function wantsCreate(hash: string): boolean {
    const query = hash.split("?")[1];
    return !!query && new URLSearchParams(query).has("create");
}

/** The same hash without "create", so the flow runs once. */
export function withoutCreate(hash: string): string {
    const [route, query = ""] = hash.split("?");
    const params = new URLSearchParams(query);
    params.delete("create");
    const rest = params.toString();
    return rest ? `${route}?${rest}` : route;
}

// "#/belote?room=ABC234&join" joins at once with the saved name (an accepted friend invite).
export function wantsAutoJoin(hash: string): boolean {
    const query = hash.split("?")[1];
    return !!query && new URLSearchParams(query).has("join");
}

/** The hash that joins or watches a friend's table. */
export type TableGame = "belote" | "poker" | "santase";

/** The game name in a sentence such as "Чака на маса за …". */
export const tableGameNames: Record<TableGame, string> = { belote: t("белот"), poker: t("покер"), santase: t("сантасе") };

export function tableHash(game: TableGame, code: string, mode: "join" | "watch"): string {
    return mode === "watch" ? `#/${game}?watch=${encodeURIComponent(code)}` : `#/${game}?room=${encodeURIComponent(code)}&join`;
}
