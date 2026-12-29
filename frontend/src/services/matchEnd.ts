import type { RecentMatch } from "./stats.ts";

/** The game that just ended. Poker has no score. */
export interface EndedMatch { game: RecentMatch["game"]; scores: number[] | null; endedAt: string }

/** The saved record of the game that just ended, or null while the server is still writing it. */
export function finishedMatch(recent: readonly RecentMatch[], { game, scores, endedAt }: EndedMatch, sawTheEnd: boolean): RecentMatch | null {
    // After a reload the snapshot's time is later than the end, so an older record with the same score counts too.
    const since = Date.parse(endedAt) - (sawTheEnd ? 10_000 : 2 * 60 * 60_000);
    return recent.find(match => match.game === game && Date.parse(match.finishedAt) >= since && (scores
        ? match.scores?.length === scores.length && match.scores.every((score, index) => score === scores[index])
        : !match.scores)) ?? null;
}

/** Quick games are between strangers, cup and league games count for points, and at a table people stay together. */
export type TableKind = "quick" | "cup" | "table";
export const tableKind = (isQuick: boolean | undefined, cupId: string | null | undefined): TableKind =>
    cupId ? "cup" : isQuick ? "quick" : "table";
