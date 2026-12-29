import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { getAccessToken, loadAchievements, loadStats } from "../../services/account";
import { achievementTexts, closestAchievements } from "../../services/achievements";
import type { AchievementProgress } from "../../services/achievements";
import { challengeNote, challengeTexts, loadChallenge } from "../../services/challenges";
import type { DailyChallenge } from "../../services/challenges";
import type { CupStanding } from "../../services/cupProgress";
import { ordinal, placeNames } from "../../services/cups";
import { finishedMatch } from "../../services/matchEnd";
import type { EndedMatch } from "../../services/matchEnd";
import { nextRank, ratingChangeLabel } from "../../services/ranks";
import { dismissAchievement, dismissChallenge, useSocial } from "../../services/social";
import { language, t } from "../../services/i18n";
import AchievementBadge from "./AchievementBadge";
import RankBadge from "./RankBadge";

interface Progress { rating: { now: number; change: number } | null; achievements: AchievementProgress[]; challenge: DailyChallenge | null }

/** What the game brought. It arrives a moment after the game, because the server saves results in the background. */
function useProgress(match: EndedMatch, sawTheEnd: boolean): Progress | null {
    const [ended] = useState(match);
    const [progress, setProgress] = useState<Progress | null>(null);
    useEffect(() => {
        let stopped = false;
        let timer = 0;
        const waits = [300, 1200, 3000, 6000];
        const look = async (attempt: number) => {
            const stats = await loadStats();
            const saved = stats && finishedMatch(stats.recent, ended, sawTheEnd);
            if (stopped) return;
            if (!saved && attempt + 1 < waits.length) {
                timer = window.setTimeout(() => void look(attempt + 1), waits[attempt + 1]);
                return;
            }
            const [achievements, challenge] = await Promise.all([loadAchievements(), loadChallenge(getAccessToken())]);
            if (stopped) return;
            const now = ended.game === "belote" ? stats?.beloteRating : ended.game === "santase" ? stats?.santaseRating : null;
            setProgress({ rating: now && saved?.ratingChange != null ? { now: now.rating, change: saved.ratingChange } : null, achievements: achievements ?? [], challenge });
        };
        timer = window.setTimeout(() => void look(0), waits[0]);
        return () => { stopped = true; window.clearTimeout(timer); };
    }, [ended, sawTheEnd]);
    return progress;
}

function Bar({ label, value, max, share }: { label: string; value: number; max: number; share: number }) {
    return <span role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className="mt-2 block h-2 overflow-hidden rounded-full bg-black/45">
        <span className="block h-full rounded-full bg-gradient-to-r from-emerald-400 to-gold-500" style={{ width: `${Math.max(3, share * 100)}%` }} />
    </span>;
}

function Row({ icon, title, side, children }: { icon: ReactNode; title: ReactNode; side?: ReactNode; children?: ReactNode }) {
    return <li className="flex items-center gap-3.5 py-3">
        <span className="grid w-12 shrink-0 place-items-center">{icon}</span>
        <div className="min-w-0 flex-1">
            <p className="flex items-baseline justify-between gap-3 text-sm font-semibold"><span className="min-w-0 text-pretty">{title}</span>{side && <span className="shrink-0 tabular-nums">{side}</span>}</p>
            {children}
        </div>
    </li>;
}

/** Rating, new achievements and the closest ones, and the day's challenge, for a signed-in player. */
export default function MatchEndProgress({ ended, fresh, rated }: { ended: EndedMatch; fresh: boolean; rated: boolean }) {
    const progress = useProgress(ended, fresh);
    // What is shown here leaves the corner of the screen, so nothing is said twice.
    const { earned, challenge: completed } = useSocial();
    const [kept, setKept] = useState<string[]>([]);
    const incoming = earned.filter(id => !kept.includes(id));
    if (incoming.length) setKept([...kept, ...incoming]);
    useEffect(() => { kept.filter(id => earned.includes(id)).forEach(dismissAchievement); }, [kept, earned]);
    const challenge = progress?.challenge;
    const showChallenge = !!challenge?.you && (!challenge.game || challenge.game === ended.game);
    useEffect(() => { if (completed && showChallenge) dismissChallenge(); }, [completed, showChallenge]);

    if (!progress && !kept.length) return <div aria-hidden="true" className="mt-3 h-40 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.03] motion-reduce:animate-none" />;
    const rating = rated ? progress?.rating : null;
    const next = rating ? nextRank(rating.now) : null;
    const closest = closestAchievements((progress?.achievements ?? []).filter(item => !kept.includes(item.id) && !item.id.startsWith("daily-")), ended.game, kept.length > 1 ? 1 : 2);
    if (!rating && !kept.length && !closest.length && !showChallenge) return null;

    return <section aria-label={t("Напредък")} className="mt-3 rounded-2xl border border-white/10 bg-felt-900/90 px-3 py-1 sm:px-5">
        <ul className="divide-y divide-white/[0.07]">
            {rating && <Row icon={<RankBadge rating={rating.now} variant="pip" className="!size-10 !text-base" />} title={<>{t("Рейтинг")} <span className="tabular-nums">{rating.now}</span></>}
                side={<span role="status" className={rating.change > 0 ? "text-emerald-300" : rating.change < 0 ? "text-red-300" : "text-soft"}>{ratingChangeLabel(rating.change)}</span>}>
                {next && <>
                    <Bar label={t("До {name}", { name: next.rank.name })} value={Math.round(next.progress * 100)} max={100} share={next.progress} />
                    <p className="mt-1.5 text-xs text-muted">{t("Още {missing} до {name}", { missing: next.missing, name: next.rank.name })}</p>
                </>}
            </Row>}
            {kept.map(id => <Row key={id} icon={<AchievementBadge icon={achievementTexts[id].icon} earned className="h-12 w-11" />} title={achievementTexts[id].title}
                side={<span role="status" className="text-xs text-gold-400">{t("Ново постижение")}</span>}>
                <p className="mt-0.5 text-xs text-muted">{achievementTexts[id].text}</p>
            </Row>)}
            {closest.map(item => <Row key={item.id} icon={<AchievementBadge icon={achievementTexts[item.id].icon} earned={false} className="h-12 w-11" />}
                title={achievementTexts[item.id].text} side={<span className="text-xs text-soft">{item.progress}/{item.target}</span>}>
                <Bar label={achievementTexts[item.id].title} value={item.progress} max={item.target} share={item.progress / item.target} />
            </Row>)}
            {showChallenge && challenge?.you && <Row icon={<span aria-hidden="true" className={`grid size-10 place-items-center rounded-full ${challenge.you.completed ? "bg-emerald-400 text-felt-950" : "bg-emerald-400/15 text-emerald-300"}`}>
                <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {challenge.you.completed ? <path d="m4.500 10.500 3.500 3.500 7.500-8" /> : <><circle cx="10" cy="10" r="7" /><circle cx="10" cy="10" r="3" /></>}
                </svg>
            </span>} title={<><span className="block text-xs font-medium text-emerald-300">{t("Предизвикателство на деня")}</span>{challengeTexts[challenge.id]}</>}
                side={<span className="text-xs text-soft">{challenge.you.completed ? challengeNote(challenge) : challenge.target > 1 && `${challenge.you.progress}/${challenge.target}`}</span>} />}
        </ul>
    </section>;
}

/** Place and points in the weekly cup or league this game was played for. */
export function CupResult({ standing }: { standing: CupStanding & { gained: number | null } }) {
    if (!standing.you) return null;
    const { place } = standing.you;
    return <section aria-label={standing.title} className="mt-3 flex items-center gap-3.5 rounded-2xl border border-gold-500/35 bg-felt-900/90 px-3 py-3 sm:px-5">
        <span aria-hidden="true" className="grid w-12 shrink-0 place-items-center text-3xl">🏆</span>
        <p className="min-w-0 flex-1 text-sm text-soft"><span className="block truncate">{standing.title}</span>
            <span className="block text-lg font-bold text-ink">{place <= 3 ? placeNames[place] : t("{value} място", { value: language === "en" ? ordinal(place) : `${place}.` })}</span></p>
        <p role="status" className="shrink-0 text-right">
            {standing.gained !== null && standing.gained > 0 && <span className="block text-sm font-semibold text-emerald-300">+{standing.gained}</span>}
            <span className="block text-lg font-bold tabular-nums">{standing.you.points === 1 ? t("1 точка") : t("{points} точки", { points: standing.you.points })}</span>
        </p>
    </section>;
}
