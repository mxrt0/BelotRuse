import { apiBase } from "./apiBase.ts";
import { getAccessToken } from "./account.ts";
import type { CupRow } from "./cups.ts";
import { fromServer, locale, t } from "./i18n.ts";

// Mirrors Leagues/LeagueEndpoints.cs (camelCase). Seasons are calendar months, scored like the cups.

export type LeagueGame = "belote" | "santase";

export interface LeagueSummary {
    code: string;
    name: string;
    game: LeagueGame;
    isOwner: boolean;
    /** False while the owner has no premium: play is paused, the table stays. */
    active: boolean;
    place: number | null;
    points: number;
}

export interface LeaguesView {
    leagues: LeagueSummary[];
    premium: boolean;
    canCreate: boolean;
    maxOwned: number;
}

export interface LeagueMemberView {
    name: string;
    avatar?: string | null;
    color?: string | null;
    photo?: string | null;
    isOwner: boolean;
    /** Only the owner gets ids, to remove someone. */
    id: string | null;
}

export interface LeagueView {
    code: string;
    name: string;
    game: LeagueGame;
    ownerName: string;
    memberCount: number;
    isOwner: boolean;
    isMember: boolean;
    active: boolean;
    members: LeagueMemberView[];
    season: { id: string; startsAt: string; endsAt: string; standings: CupRow[] } | null;
    champions: CupRow[];
}

/** Server limits, as in LeagueRules. */
export const leagueLimits = { maxMembers: 30, maxOwned: 3, maxJoined: 10, nameMin: 2, nameMax: 30 } as const;

export const leagueGameNames: Record<LeagueGame, string> = { belote: t("Белот"), santase: t("Сантасе") };

const codePattern = /^[A-HJ-NP-Z2-9]{8}$/;

/** The league code in a season id ("league-ABCDEFGH-2027-01"), or null for a weekly cup or none. */
export function leagueCodeOf(cupId: string | null | undefined): string | null {
    const code = cupId?.startsWith("league-") ? cupId.slice(7, 15) : "";
    return codePattern.test(code) ? code : null;
}

/** "#/leagues?code=ABCDEFGH" opens a league; "#/belote?league=ABCDEFGH" starts looking for a league game. */
function codeParam(hash: string, name: string): string | null {
    const query = hash.split("?")[1];
    const code = query ? new URLSearchParams(query).get(name)?.trim().toUpperCase() ?? "" : "";
    return codePattern.test(code) ? code : null;
}

export const leagueFromHash = (hash: string) => codeParam(hash, "code");
export const leagueMatchFromHash = (hash: string) => codeParam(hash, "league");

export function leagueLink(code: string, location: Pick<Location, "origin" | "pathname">): string {
    return `${location.origin}${location.pathname}#/leagues?code=${code}`;
}

/** "Януари 2030" for a season starting then. */
export function seasonName(startsAt: string): string {
    const text = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "Europe/Sofia" })
        .format(new Date(startsAt)).replace(/\s*г\.$/, ""); // bg-only
    return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

export class LeagueError extends Error {}

const errors: Record<string, string> = {
    premiumRequired: t("За да създадеш лига, ти трябва премиум."),
    tooManyOwned: t("Можеш да имаш най-много {maxOwned} лиги.", { maxOwned: leagueLimits.maxOwned }),
    full: t("Лигата е пълна ({maxMembers} души).", { maxMembers: leagueLimits.maxMembers }),
    tooMany: t("Можеш да си в най-много {maxJoined} лиги.", { maxJoined: leagueLimits.maxJoined })
};

async function call<T>(method: "GET" | "POST" | "DELETE", path: string, body?: unknown): Promise<T> {
    const token = getAccessToken();
    if (!token) throw new LeagueError(t("Влез в профила си."));
    let response: Response;
    try {
        response = await fetch(`${apiBase}/api/leagues${path}`, {
            method,
            headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
            body: body ? JSON.stringify(body) : undefined
        });
    } catch {
        throw new LeagueError(t("Няма връзка със сървъра."));
    }
    if (response.status === 404) throw new LeagueError(t("Няма такава лига."));
    if (!response.ok) {
        const reply = await response.json().catch(() => null) as { error?: string; result?: string } | null;
        const reason = reply?.error ?? reply?.result ?? "";
        throw new LeagueError(errors[reason] ?? (response.status === 400 && reason ? t("Избери друго име.") : t("Нещо се обърка. Опитай отново.")));
    }
    return response.status === 204 ? undefined as T : fromServer(await response.json() as T);
}

export const loadLeagues = () => call<LeaguesView>("GET", "");
export const loadLeague = (code: string) => call<LeagueView>("GET", `/${code}`);
export const createLeague = (name: string, game: LeagueGame) => call<{ code: string }>("POST", "", { name, game });
export const joinLeague = (code: string) => call<{ result: string }>("POST", `/${code}/join`);
export const removeMember = (code: string, memberId: string) => call<void>("DELETE", `/${code}/members/${memberId}`);
export const leaveLeague = (code: string) => call<void>("DELETE", `/${code}/membership`);
export const deleteLeague = (code: string) => call<void>("DELETE", `/${code}`);
