import { useEffect, useState } from "react";
import { loadLeaderboard, useAccount } from "../services/account";
import { leaderboardMinimumGames, winRate } from "../services/stats";
import type { GameKind, LeaderboardEntry } from "../services/stats";
import PlayerAvatar from "./PlayerAvatar";
import SiteFooter from "./ui/SiteFooter";
import RankBadge from "./ui/RankBadge";
import { track } from "../services/monitoring";
import { LoadingBlock } from "./ui/Loading";
import { Wordmark } from "./ui/Brand";

const games: { id: GameKind; label: string }[] = [{ id: "belote", label: "Белот" }, { id: "poker", label: "Покер" }, { id: "santase", label: "Сантасе" }];
const medals = ["", "bg-[#e5be78] text-[#17241d]", "bg-[#c9d1d6] text-[#1c2427]", "bg-[#c08a5b] text-[#21160d]"];

function Row({ entry }: { entry: LeaderboardEntry }) {
    return (
        <li className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${entry.isYou
            ? "bg-[#e5be78]/[0.08] ring-1 ring-[#e5be78]/40" : "odd:bg-white/[0.025]"}`}>
            <span className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums ${medals[entry.rank] ?? "text-[#8fa197]"}`}>
                {entry.rank}
            </span>
            <span className="size-10 shrink-0">
                <PlayerAvatar avatar={entry.avatar ?? undefined} color={entry.color ?? undefined} photo={entry.photo} className="rounded-full" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-[#f6f4eb]">
                    {entry.name}{entry.isYou && <span className="ml-1.5 text-xs font-normal text-[#e5be78]">(вие)</span>}
                </span>
                <span className="flex items-center gap-1.5 text-xs tabular-nums text-[#8fa197]">
                    {entry.rating != null && <RankBadge rating={entry.rating} />}
                    <span className="truncate">{entry.rating != null ? `${entry.played} игри` : `${entry.wins} победи · ${entry.played} игри`}</span>
                </span>
            </span>
            {entry.rating != null
                ? <span className="shrink-0 text-right">
                    <span className="block text-lg font-semibold leading-6 tabular-nums text-[#f6f4eb]">{entry.rating}</span>
                    <span className="block text-[11px] tabular-nums text-[#8fa197]">{winRate(entry)}% победи</span>
                </span>
                : <span className="shrink-0 text-lg font-semibold tabular-nums text-[#f6f4eb]">
                    {winRate(entry)}<span className="ml-0.5 text-xs font-medium text-[#8fa197]">%</span>
                </span>}
        </li>
    );
}

export default function LeaderboardPage({ onBack }: { onBack: () => void }) {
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
        <main lang="bg" className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#1b3328_0%,#0b1413_55%)] px-4 pb-16 text-[#f6f4eb] sm:px-7">
            <div className="mx-auto max-w-md">
                <header className="relative flex h-16 items-center justify-center">
                    <button type="button" onClick={onBack} aria-label="Назад"
                        className="absolute left-0 grid size-10 cursor-pointer place-items-center rounded-full text-[#e5be78] transition hover:bg-white/5">
                        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12.5 4.5 7 10l5.5 5.5" /></svg>
                    </button>
                    <span className="text-lg font-bold"><Wordmark accent="text-[#e5be78]" /></span>
                </header>

                <h1 className="mt-6 text-center text-2xl font-semibold tracking-tight">Класиране</h1>
                <p className="mt-1.5 text-center text-xs text-[#8fa197]">
                    Влизат играчи с профил и поне {leaderboardMinimumGames} игри без ботове.
                    {game === "belote" && " Белотът се подрежда по рейтинг."}
                    {game === "santase" && " Сантасето се подрежда по рейтинг."}
                </p>

                <div role="tablist" aria-label="Игра" className="mx-auto mt-6 grid max-w-80 grid-cols-3 rounded-xl bg-black/25 p-1">
                    {games.map(item => (
                        <button key={item.id} type="button" role="tab" aria-selected={game === item.id} onClick={() => setGame(item.id)}
                            className={`min-h-9 cursor-pointer rounded-lg text-sm font-medium transition ${game === item.id
                                ? "bg-[#e5be78] text-[#17241d] shadow" : "text-[#a9b8af] hover:text-[#f6f4eb]"}`}>
                            {item.label}
                        </button>
                    ))}
                </div>

                <section className="mt-6" aria-live="polite">
                    {entries === undefined && <LoadingBlock className="py-12" />}
                    {entries === null && <p className="py-12 text-center text-sm text-[#8fa197]">Класирането не можа да се зареди.</p>}
                    {entries?.length === 0 && <div className="rounded-3xl border border-white/[0.07] bg-white/[0.03] px-6 py-10 text-center">
                        <p className="text-3xl" aria-hidden="true">🏆</p>
                        <p className="mt-3 text-sm text-[#c9d4cd]">Още няма класирани играчи.</p>
                        <p className="mt-1 text-xs text-[#8fa197]">Изиграйте {leaderboardMinimumGames} игри с приятели, докато сте влезли в профила си.</p>
                    </div>}
                    {entries && entries.length > 0 && <ol className="space-y-1">
                        {entries.map(entry => <Row key={`${entry.rank}-${entry.name}-${entry.played}`} entry={entry} />)}
                    </ol>}
                </section>
                <SiteFooter />
            </div>
        </main>
    );
}
