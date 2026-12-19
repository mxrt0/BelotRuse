import { useEffect, useRef, useState } from "react";
import { useAccount } from "../../services/account";
import { useSocial } from "../../services/social";

const item = "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-ink transition hover:bg-white/[0.06]";

/**
 * The phone header's menu for the leaderboard and friends, which sit side by side on wider screens.
 * "Вход" stays a visible button beside it. Renders nothing while accounts load or when the site runs without them.
 */
export default function SiteMenu({ className = "" }: { className?: string }) {
    const account = useAccount();
    const requests = useSocial().data?.incoming.length ?? 0;
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const button = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!open) return;
        const close = (event: Event) => {
            if (event instanceof KeyboardEvent) {
                if (event.key !== "Escape") return;
                button.current?.focus();
            } else if (root.current?.contains(event.target as Node)) return;
            setOpen(false);
        };
        document.addEventListener("pointerdown", close);
        document.addEventListener("keydown", close);
        return () => {
            document.removeEventListener("pointerdown", close);
            document.removeEventListener("keydown", close);
        };
    }, [open]);

    if (account.status === "loading" || account.status === "off") return null;

    return <div ref={root} className={`relative ${className}`}>
        <button ref={button} type="button" aria-haspopup="true" aria-expanded={open}
            aria-label={requests > 0 ? `Меню, ${requests} ${requests === 1 ? "нова покана" : "нови покани"}` : "Меню"}
            onClick={() => setOpen(value => !value)}
            className="relative grid size-11 cursor-pointer place-items-center rounded-full border border-white/10 text-gold-400 transition hover:border-gold-500/50 aria-expanded:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400">
            <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M3.5 6h13M3.5 10h13M3.5 14h13" />
            </svg>
            {requests > 0 && <span aria-hidden="true" className="absolute right-0.5 top-0.5 size-2.5 rounded-full bg-gold-500 ring-2 ring-[#0b1413]" />}
        </button>
        {open && <nav aria-label="Меню"
            className="absolute left-0 top-full z-50 mt-2 w-56 max-w-[calc(100vw-2.5rem)] rounded-xl border border-line bg-[#0b1812] p-1.5 shadow-xl">
            <a href="#/cups" onClick={() => setOpen(false)} className={item}>Купи</a>
            <a href="#/leagues" onClick={() => setOpen(false)} className={item}>Лиги</a>
            <a href="#/premium" onClick={() => setOpen(false)} className={item}>Премиум</a>
            <a href="#/leaderboard" onClick={() => setOpen(false)} className={item}>Класиране</a>
            <a href="#/friends" onClick={() => setOpen(false)} className={item}>
                Приятели
                {requests > 0 && <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-gold-500 px-1.5 text-xs font-bold tabular-nums text-felt-950">{requests}</span>}
            </a>
        </nav>}
    </div>;
}
