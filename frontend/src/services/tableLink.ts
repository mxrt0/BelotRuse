import { inviteCode, wantsAutoJoin, wantsBots, wantsCupMatch, wantsQuickMatch, watchCode } from "./invite.ts";
import { leagueMatchFromHash } from "./leagues.ts";

/** Something a link asks a game's page to do straight away: take a seat, watch a table or look for a game. */
export type TableLink = { mode: "join" | "watch" | "league"; code: string } | { mode: "quick" | "cup" | "bots" };

/** What a hash asks for: a friend's invite ("&join"), "Наблюдавай" ("?watch="), "?league=", "?cup", "?bots" or "?quick". Null for a plain page or invite. */
export function tableLink(hash: string): TableLink | null {
    const watch = watchCode(hash);
    if (watch) return { mode: "watch", code: watch };
    const join = wantsAutoJoin(hash) ? inviteCode(hash) : null;
    if (join) return { mode: "join", code: join };
    const league = leagueMatchFromHash(hash);
    if (league) return { mode: "league", code: league };
    if (wantsBots(hash)) return { mode: "bots" };
    return wantsCupMatch(hash) ? { mode: "cup" } : wantsQuickMatch(hash) ? { mode: "quick" } : null;
}
