import { useEffect, useState } from "react";
import { getAccessToken, useAccount } from "../services/account";
import { challengeNote, challengeTexts, dayCount, loadChallenge } from "../services/challenges";
import type { DailyChallenge as Challenge } from "../services/challenges";
import { clockOffset, countdown } from "../services/cups";
import { gameNames } from "../services/siteNav";
import type { GameSection } from "../services/siteNav";
import { onAchievements } from "../services/social";
import AccountDialog from "./AccountDialog";
import { t } from "../services/i18n";

/** Today's goal and the signed-in player's streak. Hidden on a guest-only site and until it has loaded. */
export default function DailyChallenge({ here, className = "" }: {
    /** The lobby it is shown in, which needs no link to its own game. */
    here?: GameSection;
    className?: string;
}) {
    const account = useAccount();
    const { status } = account;
    const [challenge, setChallenge] = useState<Challenge | null>(null);
    const [offset, setOffset] = useState(0);
    const [now, setNow] = useState(() => Date.now());
    const [failed, setFailed] = useState(false);
    const [signIn, setSignIn] = useState(false);
    const [day, setDay] = useState(0);

    useEffect(() => {
        if (status !== "guest" && status !== "signedIn") return;
        let current = true;
        const load = () => void loadChallenge(getAccessToken()).then(next => {
            if (!current) return;
            setFailed(!next);
            if (!next) return;
            setOffset(clockOffset(next.serverTime, Date.now()));
            setNow(Date.now());
            setChallenge(next);
        });
        load();
        const stop = onAchievements(load);
        return () => { current = false; stop(); };
    }, [status, day]);

    // Midnight in Sofia brings the next goal, also to a page left open.
    useEffect(() => {
        if (!challenge) return;
        const timer = window.setInterval(() => {
            setNow(Date.now());
            if (Date.now() + offset >= Date.parse(challenge.endsAt)) setDay(count => count + 1);
        }, 30_000);
        return () => window.clearInterval(timer);
    }, [challenge, offset]);

    // A lobby keeps its place while it loads, so the tables under it don't jump.
    if (here && !challenge && !failed && status !== "off")
        return <div aria-hidden="true" className={`min-h-[7.25rem] animate-pulse rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.03] motion-reduce:animate-none ${className}`} />;
    if (!challenge || (status !== "guest" && status !== "signedIn")) return null;
    const you = status === "signedIn" ? challenge.you : null;
    const done = !!you?.completed;
    const left = countdown(Date.parse(challenge.endsAt), now + offset);
    const action = "inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-emerald-300/40 px-3.5 text-sm font-semibold text-emerald-200 transition hover:border-emerald-300 hover:bg-emerald-300 hover:text-felt-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400";

    return <section aria-label={t("Предизвикателство на деня")}
        className={`flex min-w-0 items-start gap-3.5 rounded-2xl border px-4 py-3.5 ${done ? "border-emerald-400/45 bg-emerald-400/[0.09]" : "border-emerald-400/25 bg-emerald-400/[0.045]"} ${className}`}>
        <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-full ${done ? "bg-emerald-400 text-felt-950" : "bg-emerald-400/15 text-emerald-300"}`}>
            <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {done ? <path d="m4.500 10.500 3.500 3.500 7.500-8" /> : <><circle cx="10" cy="10" r="7" /><circle cx="10" cy="10" r="3" /></>}
            </svg>
        </span>
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
            <div className="min-w-0 flex-[1_1_10rem]">
                <p className="flex flex-wrap gap-x-2 text-xs text-muted">
                    <span className="font-medium text-emerald-300">{t("Предизвикателство на деня")}</span>
                    {!done && left && <span className="tabular-nums">{t("още {left}", { left })}</span>}
                </p>
                <p className="mt-0.5 text-pretty font-semibold leading-5">{challengeTexts[challenge.id]}</p>
                <p className="mt-1 text-pretty text-xs leading-4 text-soft empty:hidden">{challengeNote({ ...challenge, you })}</p>
                {you && !done && challenge.target > 1 && <div className="mt-2 flex max-w-60 items-center gap-2">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label={t("Напредък")} aria-valuemin={0} aria-valuemax={challenge.target} aria-valuenow={you.progress}>
                        <span className="block h-full rounded-full bg-emerald-400" style={{ width: `${you.progress / challenge.target * 100}%` }} />
                    </span>
                    <span className="text-xs tabular-nums text-muted">{you.progress}/{challenge.target}</span>
                </div>}
            </div>
            {!you ? <button type="button" onClick={() => setSignIn(true)} className={action}>{t("Вход")}</button>
                : done ? you.bestStreak > you.streak && <span className="text-xs text-muted">{t("Най-дълга серия:")} <span className="font-semibold tabular-nums text-soft">{dayCount(you.bestStreak)}</span></span>
                    : challenge.game && challenge.game !== here && <a href={`#/${challenge.game}`} className={action}>{t("Към {gameNames}", { gameNames: gameNames[challenge.game] })}</a>}
        </div>
        {signIn && <AccountDialog onClose={() => setSignIn(false)} />}
    </section>;
}
