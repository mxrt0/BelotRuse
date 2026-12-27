// Mirrors the API's StatsView (BelotRuse.Api/Accounts/Matches.cs).
import { t } from "./i18n.ts";
export interface MatchStats { played: number; wins: number }
export interface RecentPlayer { name: string; team: number | null; place: number; isBot: boolean; isYou: boolean }
export interface RecentMatch {
    game: "belote" | "poker" | "santase";
    finishedAt: string;
    hasBots: boolean;
    place: number;
    scores: number[] | null;
    players: RecentPlayer[];
    /** How much this match moved the Belote or Santase rating; null when it wasn't rated. */
    ratingChange?: number | null;
    /** You left this game, so it is your loss. */
    left?: boolean;
    /** False for games with bots, and for a loss after someone else left. */
    counted?: boolean;
}
export interface PlayerRating { rating: number; peak: number; games: number }
export interface PlayerStats {
    belote: MatchStats; poker: MatchStats; santase?: MatchStats; recent: RecentMatch[];
    beloteRating?: PlayerRating | null; santaseRating?: PlayerRating | null;
}
export type GameKind = RecentMatch["game"];
// Mirrors LeaderboardEntry. The server ranks only players with enough games without bots.
export interface LeaderboardEntry {
    rank: number; name: string; avatar: string | null; color: string | null; photo: string | null;
    played: number; wins: number; isYou: boolean;
    /** The address of their page, also when it is hidden. */
    playerId?: string | null;
    /** Belote and Santase: the player's rating, which orders those boards. */
    rating?: number | null;
}
export const leaderboardMinimumGames = 5;

/** Whole-percent win rate, or null before the first counted game. */
export function winRate({ played, wins }: MatchStats): number | null {
    return played > 0 ? Math.round((wins / played) * 100) : null;
}

const ordinals = ["", t("1-во"), t("2-ро"), t("3-то"), t("4-то"), t("5-то"), t("6-то")];

export const gameLabels: Record<GameKind, string> = { belote: t("Белот"), poker: t("Покер"), santase: t("Сантасе") };

/** "Победа" / "Загуба" for Belote and Santase; the finishing place for poker. */
export function resultLabel(match: RecentMatch): string {
    if (match.left) return t("Напусна");
    if (match.game !== "poker") return match.place === 1 ? t("Победа") : t("Загуба##match");
    return t("{value} място", { value: ordinals[match.place] ?? t("{place}-то", { place: match.place }) });
}

export function isWin(match: RecentMatch): boolean {
    return match.place === 1;
}

/** One line about who else played: partner and opponents in Belote, the opponent in Santase, the field size in poker. */
export function matchDetails(match: RecentMatch): string {
    const you = match.players.find(player => player.isYou);
    if (match.game === "poker") return t("от {length} играчи", { length: match.players.length });
    if (match.game === "santase") {
        const opponent = match.players.find(player => !player.isYou);
        return opponent ? t("срещу {name}", { name: opponent.name }) : "";
    }
    const partner = match.players.find(player => !player.isYou && player.team === you?.team);
    const opponents = match.players.filter(player => player.team !== you?.team).map(player => player.name);
    return [partner && t("с {name}", { name: partner.name }), opponents.length > 0 && t("срещу {value}", { value: opponents.join(t(" и ")) })].filter(Boolean).join(" · ");
}

/** Why a game changed nothing in your stats, or "" when it counted. */
export function uncountedNote(match: RecentMatch): string {
    return match.hasBots ? t("с ботове") : match.counted === false ? t("не се брои") : "";
}

/** The final score with the player's own side first, e.g. "151 : 80". */
export function scoreLine(match: RecentMatch): string | null {
    // Santase scores follow the seats, which aren't sent; the winner is the one who reached 11.
    // A match ended by leaving has no 11, so whose points are whose can't be told.
    if (match.game === "santase" && match.scores?.length === 2) {
        if (Math.max(...match.scores) < 11) return null;
        const [high, low] = [Math.max(...match.scores), Math.min(...match.scores)];
        return isWin(match) ? `${high} : ${low}` : `${low} : ${high}`;
    }
    const team = match.players.find(player => player.isYou)?.team;
    if (match.game !== "belote" || !match.scores || match.scores.length !== 2 || team == null) return null;
    const [mine, theirs] = team === 0 ? match.scores : [match.scores[1], match.scores[0]];
    return `${mine} : ${theirs}`;
}

const months = [t("яну"), t("фев"), t("мар"), t("апр"), t("май"), t("юни"), t("юли"), t("авг"), t("сеп"), t("окт"), t("ное"), t("дек")];

/** A short local date such as "13 дек"; the year is added for older games. */
export function shortDate(iso: string, now = new Date()): string {
    const date = new Date(iso);
    const day = `${date.getDate()} ${months[date.getMonth()]}`;
    return date.getFullYear() === now.getFullYear() ? day : `${day} ${date.getFullYear()}`;
}
