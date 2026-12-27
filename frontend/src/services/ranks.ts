// Belote ranks by rating. Ratings come from the server (Accounts/Ratings.cs); a new player starts at 1000.
import { t } from "./i18n.ts";
export type RankId = "novice" | "player" | "belotist" | "master" | "grandmaster";

export interface Rank { id: RankId; name: string; letter: string; min: number }

export const ranks: readonly Rank[] = [
    { id: "novice", name: t("Новак"), letter: t("Н"), min: -Infinity },
    { id: "player", name: t("Картоиграч"), letter: t("К"), min: 900 },
    { id: "belotist", name: t("Белотаджия"), letter: t("Б"), min: 1100 },
    { id: "master", name: t("Майстор"), letter: t("М"), min: 1300 },
    { id: "grandmaster", name: t("Гросмайстор"), letter: t("Г"), min: 1500 }
];

export const startingRating = 1000;

export function rankFor(rating: number): Rank {
    return ranks.findLast(rank => rating >= rank.min) ?? ranks[0];
}

/** The next rank and how far along the player is towards it (0–1); null at the top. */
export function nextRank(rating: number): { rank: Rank; missing: number; progress: number } | null {
    const index = ranks.indexOf(rankFor(rating));
    const next = ranks[index + 1];
    if (!next) return null;
    const floor = Number.isFinite(ranks[index].min) ? ranks[index].min : next.min - 200;
    return { rank: next, missing: next.min - rating, progress: Math.min(1, Math.max(0, (rating - floor) / (next.min - floor))) };
}

/** "+18" / "−7" / "±0" for a rating change. */
export function ratingChangeLabel(change: number): string {
    return change > 0 ? `+${change}` : change < 0 ? `−${Math.abs(change)}` : "±0";
}
