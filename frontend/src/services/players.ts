import { apiBase } from "./apiBase.ts";
import type { CupGame } from "./cups.ts";
import type { MatchStats } from "./stats.ts";

/** Who may open a player's page; the same values as ProfileRules.Visibilities (tests/players.test.mjs compares them). */
export type ProfileVisibility = "players" | "friends" | "nobody";
export const visibilityChoices: { id: ProfileVisibility; label: string; hint: string }[] = [
    { id: "players", label: "Играчи с профил", hint: "Всеки, който е влязъл в сайта." },
    { id: "friends", label: "Само приятели", hint: "За останалите страницата не съществува." },
    { id: "nobody", label: "Никой", hint: "Виждаш я само ти." }
];

export type PlayerRelation = "you" | "friends" | "requested" | "incoming" | "canAdd" | "none";

/** GET /api/players/{id}, mirroring PlayerView in Players.cs. */
export interface PlayerView {
    name: string;
    avatar: string | null;
    color: string | null;
    photo: string | null;
    relation: PlayerRelation;
    belote: MatchStats;
    poker: MatchStats;
    santase: MatchStats;
    beloteRating: number | null;
    santaseRating: number | null;
    /** Ids of the earned ones, latest first. */
    achievements: string[];
    cups: { cupId: string; game: CupGame; place: number; startsAt: string }[];
}

export const playerHash = (id: string) => `#/player?id=${id}`;

/** "#/player?id=…" → the page address, or null when it can't be one. */
export function playerIdFromHash(hash: string): string | null {
    const id = new URLSearchParams(hash.split("?")[1] ?? "").get("id") ?? "";
    return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ? id.toLowerCase() : null;
}

/** "hidden" also stands for a page that doesn't exist: the server never says which. Null when it can't be reached. */
export async function loadPlayer(id: string, accessToken: string | null): Promise<PlayerView | "hidden" | null> {
    try {
        const response = await fetch(`${apiBase}/api/players/${id}`, { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} });
        return response.ok ? await response.json() as PlayerView : response.status === 404 ? "hidden" : null;
    } catch {
        return null;
    }
}
