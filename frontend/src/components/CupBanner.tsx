import { useEffect, useState } from "react";
import { getAccessToken } from "../services/account";
import { clockOffset, countdown, cupStartLabel, cupTitles, loadCups } from "../services/cups";
import type { CupGameView } from "../services/cups";
import { t } from "../services/i18n";

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The home page's strip for the weekly cups: open now, or when the next one starts. Hidden when there are none. */
export default function CupBanner({ className = "" }: { className?: string }) {
    const [cups, setCups] = useState<{ games: CupGameView[]; offset: number } | null>(null);
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        let current = true;
        void loadCups(getAccessToken()).then(view => {
            if (current && view?.enabled) setCups({ games: view.games, offset: clockOffset(view.serverTime, Date.now()) });
        });
        return () => { current = false; };
    }, []);
    useEffect(() => {
        if (!cups) return;
        const timer = window.setInterval(() => setNow(Date.now()), 30_000);
        return () => window.clearInterval(timer);
    }, [cups]);

    if (!cups) return null;
    const serverNow = now + cups.offset;
    const open = cups.games.find(game => game.current);
    const next = [...cups.games].filter(game => game.next)
        .sort((a, b) => Date.parse(a.next!.startsAt) - Date.parse(b.next!.startsAt))[0];
    const shown = open ?? next;
    if (!shown) return null;

    return (
        <a href="#/cups"
            className={`group mb-3 flex items-center gap-3.5 rounded-2xl border px-4 py-3.5 transition duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400 md:mb-4 lg:rounded-xl lg:py-2.5 ${className} ${open
                ? "border-gold-500/50 bg-gold-500/[0.09] hover:border-gold-500/80 hover:bg-gold-500/[0.14]"
                : "border-gold-500/20 bg-gold-500/[0.04] hover:border-gold-500/55 hover:bg-gold-500/[0.09]"}`}>
            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-gold-500/15 text-2xl transition-transform duration-200 group-hover:scale-110 motion-reduce:transform-none lg:size-10 lg:text-xl">🏆</span>
            <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-2.5">
                <span className="min-w-0">
                    <span className="block font-semibold leading-6">{cupTitles[shown.game]}{open && <span className="ml-2 text-xs font-medium text-gold-400">{t("играе се сега")}</span>}</span>
                    <span className="block text-sm text-soft">
                        {open ? t("Остават {value}", { value: countdown(Date.parse(open.current!.endsAt), serverNow) || t("минути") }) : t("{capital} ч.", { capital: capital(cupStartLabel(next!.next!)) })}
                    </span>
                </span>
                <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors duration-200 ${open
                    ? "border-gold-500 bg-gold-500 text-felt-950 group-hover:border-gold-400 group-hover:bg-gold-400"
                    : "border-gold-500/45 text-gold-400 group-hover:border-gold-500 group-hover:bg-gold-500 group-hover:text-felt-950 group-focus-visible:border-gold-500 group-focus-visible:bg-gold-500 group-focus-visible:text-felt-950"}`}>
                    {open ? t("Играй") : t("Виж турнира")}
                    <svg viewBox="0 0 20 20" aria-hidden="true" className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transform-none" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m7.5 4.5 5.5 5.5-5.5 5.5" /></svg>
                </span>
            </span>
        </a>
    );
}
