import type { CupRow } from "../../services/cups";
import { playerHash } from "../../services/players";
import PlayerAvatar from "../PlayerAvatar";
import { t } from "../../services/i18n";

const medals = ["", "bg-gold-500 text-felt-950", "bg-soft text-[#1c2427]", "bg-[#c08a5b] text-[#21160d]"];

/** One row of a cup or league table: place, player, wins and points; your own row is outlined. */
export default function StandingRow({ row }: { row: CupRow }) {
    return (
        <li className={`relative flex items-center gap-3 rounded-2xl px-3 py-2.5 ${row.isYou
            ? "bg-gold-500/[0.08] ring-1 ring-gold-500/40" : "odd:bg-white/[0.025]"}`}>
            <span className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums ${medals[row.place] ?? "text-muted"}`}>
                {row.place}
            </span>
            <span className="size-10 shrink-0">
                <PlayerAvatar avatar={row.avatar ?? undefined} color={row.color ?? undefined} photo={row.photo} className="rounded-full" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">
                    {row.playerId ? <a href={playerHash(row.playerId)} className="outline-none after:absolute after:inset-0 after:rounded-2xl hover:text-gold-400 focus-visible:after:outline-2 focus-visible:after:outline-gold-400">{row.name}</a> : row.name}{row.isYou && <span className="ml-1.5 text-xs font-normal text-gold-500">{t("(ти)")}</span>}
                </span>
                <span className="block text-xs tabular-nums text-muted">{t("{wins} {word} от {games} {word2}", { wins: row.wins, word: row.wins === 1 ? t("победа") : t("победи"), games: row.games, word2: row.games === 1 ? t("игра") : t("игри") })}</span>
            </span>
            <span className="shrink-0 text-lg font-semibold tabular-nums text-ink">
                {row.points}<span className="ml-1 text-xs font-medium text-muted">{t("т.")}</span>
            </span>
        </li>
    );
}
