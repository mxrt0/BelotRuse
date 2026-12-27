import { useEffect, useState } from "react";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { loadStats, useAccount } from "../../services/account";
import { achievementTexts } from "../../services/achievements";
import { finishedMatch } from "../../services/matchEnd";
import { ratingChangeLabel } from "../../services/ranks";
import { dismissAchievement, useSocial } from "../../services/social";
import AchievementBadge from "./AchievementBadge";
import MatchEndActions from "./MatchEndActions";
import { t } from "../../services/i18n";

/** What the server needs to have saved before the rating change can be shown. */
export interface RatedMatch { game: "belote" | "santase"; scores: number[]; endedAt: string }

/** The rating change arrives a moment after the game, because the server saves results in the background. */
function useRatingChange(match: RatedMatch | undefined, sawTheEnd: boolean): number | null {
    const signedIn = useAccount().status === "signedIn";
    const [ended] = useState(match);
    const [change, setChange] = useState<number | null>(null);
    useEffect(() => {
        if (!ended || !signedIn) return;
        let stopped = false;
        let timer = 0;
        const waits = [300, 1200, 3000, 6000];
        const look = async (attempt: number) => {
            const stats = await loadStats();
            if (stopped) return;
            const saved = stats && finishedMatch(stats.recent, ended.game, ended.scores, ended.endedAt, sawTheEnd);
            if (saved) setChange(saved.ratingChange ?? null);
            else if (attempt + 1 < waits.length) timer = window.setTimeout(() => void look(attempt + 1), waits[attempt + 1]);
        };
        timer = window.setTimeout(() => void look(0), waits[0]);
        return () => { stopped = true; window.clearTimeout(timer); };
    }, [ended, signedIn, sawTheEnd]);
    return change;
}

const suits = ["♠", "♥", "♦", "♣"];
/** One short burst behind the result. It never takes a click. */
function WinBurst() {
    return <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
        {Array.from({ length: 16 }, (_, index) => {
            const angle = index / 16 * 2 * Math.PI;
            const reach = index % 2 ? 150 : 105;
            return <span key={index} className={`win-burst ${index % 4 === 1 || index % 4 === 2 ? "text-red-300" : "text-gold-400"}`}
                style={{ "--burst-x": `${Math.cos(angle) * reach * 1.2}px`, "--burst-y": `${Math.sin(angle) * reach}px`, animationDelay: `${index % 4 * 40}ms` } as CSSProperties}>
                {suits[index % 4]}
            </span>;
        })}
    </span>;
}

/** The end of a match, the same in every game: result, score, rating and achievements, then what to do next. */
export default function MatchEnd({ title, won, fresh, note, score, rated, actions, children }: {
    title: string;
    /** You won; spectators and losers get no burst. */
    won: boolean;
    /** The match ended while this page was open. */
    fresh: boolean;
    note?: ReactNode;
    score?: { label: string; value: number }[];
    rated?: RatedMatch;
    /** Missing for spectators. */
    actions?: ComponentProps<typeof MatchEndActions>;
    children?: ReactNode;
}) {
    const [celebrate] = useState(won && fresh);
    const change = useRatingChange(actions ? rated : undefined, fresh);
    // Achievements shown here leave the corner of the screen, so nothing is said twice.
    const { earned } = useSocial();
    const [kept, setKept] = useState<string[]>([]);
    const incoming = actions ? earned.filter(id => !kept.includes(id)) : [];
    if (incoming.length) setKept([...kept, ...incoming]);
    useEffect(() => { kept.filter(id => earned.includes(id)).forEach(dismissAchievement); }, [kept, earned]);

    return <section aria-label={title} className="match-end-enter relative w-full rounded-2xl border border-gold-500/60 bg-[var(--felt-menu)] p-4 text-center text-white shadow-2xl sm:p-5">
        {celebrate && <WinBurst />}
        <div className="relative">
            <h2 role="status" className={`text-2xl font-bold sm:text-3xl ${won ? "text-gold-400" : "text-white"}`}>{title}</h2>
            {note && <p className="mt-1 text-sm text-balance text-white/80">{note}</p>}
            {score && <dl className="mx-auto mt-3 flex max-w-xs items-end justify-center gap-4">
                {score.map(({ label, value }, index) => <div key={index} className="flex min-w-0 flex-1 flex-col-reverse">
                    <dt className="truncate text-xs text-white/75">{label}</dt>
                    <dd className="text-3xl font-bold tabular-nums">{value}</dd>
                </div>)}
            </dl>}
            {change !== null && <p role="status" className="mt-3 text-sm text-white/85">{t("Рейтинг")} <strong className={`tabular-nums ${change > 0 ? "text-emerald-300" : change < 0 ? "text-red-300" : ""}`}>{ratingChangeLabel(change)}</strong></p>}
            {kept.length > 0 && <ul aria-label={t("Нови постижения")} className="mt-3 flex flex-wrap justify-center gap-2">
                {kept.map(id => <li key={id} className="flex items-center gap-2 rounded-xl bg-black/25 py-1 pl-1.5 pr-3 text-sm font-semibold">
                    <AchievementBadge icon={achievementTexts[id].icon} earned className="h-9 w-8" />{achievementTexts[id].title}
                </li>)}
            </ul>}
            {actions && <MatchEndActions {...actions} />}
            {children}
        </div>
    </section>;
}
