import SiteTopbar from "./ui/SiteTopbar";
import { useEffect, useState } from "react";
import { loadLeaderboard, useAccount } from "../services/account";
import { leaderboardMinimumGames, winRate } from "../services/stats";
import type { GameKind, LeaderboardEntry } from "../services/stats";
import PlayerAvatar from "./PlayerAvatar";
import SiteFooter from "./ui/SiteFooter";
import EmptyState from "./ui/EmptyState";
import { pageTitle } from "./ui/styles";
import RankBadge from "./ui/RankBadge";
import { playerHash } from "../services/players";
import { track } from "../services/monitoring";
import { LoadingBlock } from "./ui/Loading";
import { t } from "../services/i18n";

const games: { id: GameKind; label: string }[] = [{ id: "belote", label: t("Белот") }, { id: "poker", label: t("Покер") }, { id: "santase", label: t("Сантасе") }];
const medals = ["", "bg-gold-500 text-felt-950", "bg-soft text-[#1c2427]", "bg-[#c08a5b] text-[#21160d]"];

function Row({ entry }: { entry: LeaderboardEntry }) {
    return (
        <li className={`relative flex items-center gap-3 rounded-2xl px-3 py-2.5 ${entry.isYou
            ? "bg-gold-500/[0.08] ring-1 ring-gold-500/40" : "odd:bg-white/[0.025]"}`}>
            <span className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums ${medals[entry.rank] ?? "text-muted"}`}>
                {entry.rank}
            </span>
            <span className="size-10 shrink-0">
                <PlayerAvatar avatar={entry.avatar ?? undefined} color={entry.color ?? undefined} photo={entry.photo} className="rounded-full" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">
                    {entry.playerId ? <a href={playerHash(entry.playerId)} className="outline-none after:absolute after:inset-0 after:rounded-2xl hover:text-gold-400 focus-visible:after:outline-2 focus-visible:after:outline-gold-400">{entry.name}</a> : entry.name}{entry.isYou && <span className="ml-1.5 text-xs font-normal text-gold-500">{t("(ти)")}</span>}
                </span>
                <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs tabular-nums text-muted">
                    {entry.rating != null && <RankBadge rating={entry.rating} />}
                    <span className="truncate">{entry.rating != null ? t("{played} игри", { played: entry.played }) : t("{wins} победи · {played} игри", { wins: entry.wins, played: entry.played })}</span>
                </span>
            </span>
            {entry.rating != null
                ? <span className="shrink-0 text-right">
                    <span className="block text-lg font-semibold leading-6 tabular-nums text-ink">{entry.rating}</span>
                    <span className="block text-[11px] tabular-nums text-muted">{t("{winRate}% победи", { winRate: winRate(entry) })}</span>
                </span>
                : <span className="shrink-0 text-lg font-semibold tabular-nums text-ink">
                    {winRate(entry)}<span className="ml-0.5 text-xs font-medium text-muted">%</span>
                </span>}
        </li>
    );
}

export default function LeaderboardPage() {
    const account = useAccount();
    const [game, setGame] = useState<GameKind>("belote");
    const [loaded, setLoaded] = useState<{ game: GameKind; entries: LeaderboardEntry[] | null }>();
    const entries = loaded?.game === game ? loaded.entries : undefined;
    useEffect(() => { track("leaderboard_viewed"); }, []);

    useEffect(() => { window.scrollTo(0, 0); }, []);
    useEffect(() => {
        if (account.status === "loading") return;
        let current = true;
        void loadLeaderboard(game).then(result => { if (current) setLoaded({ game, entries: result }); });
        return () => { current = false; };
    }, [game, account.status]);

    return (
        <main className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#1b3328_0%,#0b1413_55%)] pb-16 text-ink">
            <SiteTopbar active="leaderboard" />
            <div className="mx-auto max-w-md px-4 sm:px-7 lg:max-w-3xl">

                <h1 className={`${pageTitle} mt-6 text-center`}>{t("Класиране")}</h1>
                <p className="mt-1.5 text-center text-xs text-muted">
                    {t("За играчи с поне {leaderboardMinimumGames} игри без ботове.", { leaderboardMinimumGames })}
                </p>

                <div role="tablist" aria-label={t("Игра")} className="mx-auto mt-6 grid max-w-80 grid-cols-3 rounded-xl bg-black/25 p-1">
                    {games.map(item => (
                        <button key={item.id} type="button" role="tab" aria-selected={game === item.id} onClick={() => setGame(item.id)}
                            className={`min-h-9 cursor-pointer rounded-lg text-sm font-medium transition ${game === item.id
                                ? "bg-gold-500 text-felt-950 shadow" : "text-soft hover:text-ink"}`}>
                            {item.label}
                        </button>
                    ))}
                </div>

                <section className="mt-6" aria-live="polite">
                    {entries === undefined && <LoadingBlock className="py-12" />}
                    {entries === null && <p className="py-12 text-center text-sm text-muted">{t("Класирането не можа да се зареди.")}</p>}
                    {entries?.length === 0 && <EmptyState art={<span className="text-3xl">🏆</span>} title={t("Още няма класирани играчи")} />}
                    {entries && entries.length > 0 && <ol className="space-y-1">
                        {entries.map(entry => <Row key={`${entry.rank}-${entry.name}-${entry.played}`} entry={entry} />)}
                    </ol>}
                </section>
                <SiteFooter />
            </div>
        </main>
    );
}
