import { useEffect, useState } from "react";
import { getAccessToken } from "../services/account";
import { clockOffset, countdown, cupStartLabel, cupTitles, loadCups } from "../services/cups";
import type { CupGameView } from "../services/cups";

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
            className={`mb-3 flex items-center gap-3.5 rounded-2xl border px-4 py-3.5 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400 md:mb-4 lg:rounded-xl lg:py-2 ${className} ${open
                ? "border-gold-500/50 bg-gold-500/[0.09] hover:bg-gold-500/[0.14]"
                : "border-white/10 bg-white/[0.03] hover:border-gold-500/40"}`}>
            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-gold-500/15 text-2xl lg:size-8 lg:text-base">🏆</span>
            <span className="min-w-0 flex-1 lg:flex lg:items-baseline lg:gap-3">
                <span className="block font-semibold lg:text-sm">{cupTitles[shown.game]}{open && <span className="ml-2 text-xs font-medium text-gold-400">тече сега</span>}</span>
                <span className="block truncate text-sm text-soft">
                    {open
                        ? `Остават ${countdown(Date.parse(open.current!.endsAt), serverNow) || "минути"}. Безплатно, за всички с профил.`
                        : `${cupStartLabel(next!.next!)} ч. Безплатно, за всички с профил.`}
                </span>
            </span>
            <span className={`hidden shrink-0 rounded-full px-4 py-2 text-sm font-semibold min-[420px]:block lg:rounded-lg lg:py-1.5 ${open
                ? "bg-gold-500 text-felt-950" : "border border-gold-500/45 text-gold-400"}`}>
                {open ? "Играй" : "Виж"}
            </span>
        </a>
    );
}
