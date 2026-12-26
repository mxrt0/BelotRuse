import type { RecentMatch } from "./stats.ts";

/** The saved record of the game that just ended, or null while the server is still writing it. */
export function finishedMatch(recent: readonly RecentMatch[], game: RecentMatch["game"], scores: readonly number[], endedAt: string, sawTheEnd: boolean): RecentMatch | null {
    // After a reload the snapshot's time is later than the end, so an older record with the same score counts too.
    const since = Date.parse(endedAt) - (sawTheEnd ? 10_000 : 2 * 60 * 60_000);
    return recent.find(match => match.game === game && Date.parse(match.finishedAt) >= since &&
        match.scores?.length === scores.length && match.scores.every((score, index) => score === scores[index])) ?? null;
}
