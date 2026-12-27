import { apiBase } from "./apiBase.ts";
import { fromServer, language, locale, t } from "./i18n.ts";

/** Mirrors Cups/CupEndpoints.cs (camelCase). */
export type CupGame = "belote" | "santase";

export interface CupTime {
    id: string;
    startsAt: string;
    endsAt: string;
}

export interface CupRow {
    place: number;
    name: string;
    avatar?: string | null;
    color?: string | null;
    photo?: string | null;
    points: number;
    games: number;
    wins: number;
    isYou: boolean;
    /** The address of their page. */
    playerId?: string | null;
}

export interface CupGameView {
    game: CupGame;
    current: CupTime | null;
    next: CupTime | null;
    previous: CupTime | null;
    standings: CupRow[];
    you: CupRow | null;
    winners: CupRow[];
}

export interface CupsView {
    enabled: boolean;
    serverTime: string;
    games: CupGameView[];
}

export interface CupAward {
    cupId: string;
    game: CupGame;
    place: number;
    startsAt: string;
    prizeDays: number;
}

/** Mirrors CupScoring in Cups/CupSchedule.cs. */
export const cupPoints = { win: 2, streakWin: 3 } as const;
export const cupPrizeDays = [30, 7, 7] as const;

export const cupGameNames: Record<CupGame, string> = { belote: t("Белот"), santase: t("Сантасе") };
export const cupTitles: Record<CupGame, string> = { belote: t("Неделен турнир"), santase: t("Съботен турнир") };
/** The same names inside a sentence: "1-во място в неделния турнир". */
const cupTitlesInText: Record<CupGame, string> = { belote: t("неделния турнир"), santase: t("съботния турнир") };

/** The table link that starts a cup search ("#/belote?cup"). */
export function cupHref(game: CupGame): string {
    return `#/${game}?cup`;
}

/** The cups page and home card poll this; it never throws. */
export async function loadCups(accessToken: string | null): Promise<CupsView | null> {
    try {
        const response = await fetch(`${apiBase}/api/cups`, { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} });
        return response.ok ? fromServer(await response.json() as CupsView) : null;
    } catch {
        return null;
    }
}

export async function loadTrophies(accessToken: string | null): Promise<CupAward[] | null> {
    if (!accessToken) return null;
    try {
        const response = await fetch(`${apiBase}/api/cups/trophies`, { headers: { Authorization: `Bearer ${accessToken}` } });
        return response.ok ? await response.json() as CupAward[] : null;
    } catch {
        return null;
    }
}

/** How far the server's clock is ahead of this one, so countdowns don't depend on a wrong local clock. */
export function clockOffset(serverTime: string, receivedAt: number): number {
    return Date.parse(serverTime) - receivedAt;
}

/** "2 д 4 ч", "3 ч 05 мин", "12:09" (minutes and seconds in the last hour), or "" once it's due. */
export function countdown(untilMs: number, nowMs: number): string {
    const seconds = Math.floor((untilMs - nowMs) / 1000);
    if (seconds <= 0) return "";
    const days = Math.floor(seconds / 86_400);
    const hours = Math.floor(seconds % 86_400 / 3600);
    const minutes = Math.floor(seconds % 3600 / 60);
    if (days > 0) return t("{days} д {hours} ч", { days, hours });
    if (hours > 0) return t("{hours} ч {value} мин", { hours, value: String(minutes).padStart(2, "0") });
    return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

const sofia = "Europe/Sofia";

/** "неделя, 20:00" — the cup's start in Bulgarian time. */
export function cupStartLabel(time: CupTime): string {
    const start = new Date(time.startsAt);
    const day = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: sofia }).format(start);
    const hour = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: sofia }).format(start);
    return `${day}, ${hour}`;
}

/** "20:00–21:30" in Bulgarian time. */
export function cupHoursLabel(time: CupTime): string {
    const format = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: sofia });
    return `${format.format(new Date(time.startsAt))}–${format.format(new Date(time.endsAt))}`;
}

/** "6 януари 2030" for a trophy. */
export function cupDateLabel(startsAt: string): string {
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: sofia })
        .format(new Date(startsAt)).replace(/\s*г\.$/, ""); // bg-only
}

/** A masculine ordinal as Bulgarians write it with digits: 1-ви, 2-ри, 3-ти, 5-и, 7-ми, 11-и, 21-ви; 1st, 2nd, 3rd, 11th in English. */
export function ordinal(place: number): string {
    const lastTwo = place % 100;
    const last = place % 10;
    const teen = lastTwo >= 11 && lastTwo <= 19;
    if (language === "en") return `${place}${(!teen && ["th", "st", "nd", "rd"][last]) || "th"}`;
    return `${place}-${(!teen && ["и", "ви", "ри", "ти", "ти", "и", "и", "ми", "ми"][last]) || "и"}`; // bg-only
}

export const placeNames = ["", t("1-во място"), t("2-ро място"), t("3-то място")] as const;

/** The text shared with a cup result. */
export function shareText(game: CupGame, row: Pick<CupRow, "place" | "points">, siteName: string): string {
    const place = row.place <= 3 ? placeNames[row.place] : t("{place}. място", { place: row.place });
    return t("{place} в {cupTitlesInText} по {value} на {siteName} с {points} точки. Ела в следващия!", { place, cupTitlesInText: cupTitlesInText[game], value: cupGameNames[game].toLowerCase(), siteName, points: row.points });
}
