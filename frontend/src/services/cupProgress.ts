import { getAccessToken } from "./account.ts";
import { cupTitles, loadCups } from "./cups.ts";
import type { CupRow } from "./cups.ts";
import { leagueCodeOf, loadLeague } from "./leagues.ts";

/** Your standing in a weekly cup or a league season, and whether it can still be played. */
export interface CupStanding { title: string; open: boolean; you: Pick<CupRow, "place" | "points" | "games"> | null }

export async function loadStanding(cupId: string): Promise<CupStanding | null> {
    const code = leagueCodeOf(cupId);
    if (code) {
        const league = await loadLeague(code).catch(() => null);
        return league ? { title: league.name, open: league.active && league.season?.id === cupId,
            you: league.season?.standings.find(row => row.isYou) ?? null } : null;
    }
    const cup = (await loadCups(getAccessToken()))?.games.find(item => cupId.startsWith(item.game));
    return cup ? { title: cupTitles[cup.game], open: cup.current?.id === cupId, you: cup.current && cup.current.id !== cupId ? null : cup.you } : null;
}

// What you had when this game began, to show what it brought. Kept only for the last cup played in this tab.
let before: { cupId: string; points: number; games: number } | null = null;

export async function rememberStanding(cupId: string): Promise<void> {
    const standing = await loadStanding(cupId);
    if (standing) before = { cupId, points: standing.you?.points ?? 0, games: standing.you?.games ?? 0 };
}

export const standingBefore = (cupId: string) => before?.cupId === cupId ? before : null;
