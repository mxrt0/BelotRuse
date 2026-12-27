import { useEffect, useRef, useState } from "react";
import { createHash, createLabels, gameNames } from "../../services/siteNav";
import type { GameSection } from "../../services/siteNav";
import { createButton, PlusIcon } from "./topbarStyles";
import { t } from "../../services/i18n";

const games: readonly { id: GameSection; hint: string }[] = [
    { id: "belote", hint: t("За четирима") },
    { id: "poker", hint: "Texas Hold’em" },
    { id: "santase", hint: t("За двама") }
];

/** Outside a game's pages the topbar's "Създай маса" first asks which game the table is for. Desktop only. */
export default function CreateMenu() {
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const button = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!open) return;
        const onPointer = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
        const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); button.current?.focus(); } };
        document.addEventListener("pointerdown", onPointer);
        document.addEventListener("keydown", onKey);
        return () => { document.removeEventListener("pointerdown", onPointer); document.removeEventListener("keydown", onKey); };
    }, [open]);

    return <div ref={root} className="relative hidden lg:block" onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
        <button ref={button} type="button" aria-expanded={open} aria-controls="create-menu" onClick={() => setOpen(value => !value)} className={`inline-flex ${createButton}`}>
            <PlusIcon />{t("Създай маса")}
            <svg viewBox="0 0 20 20" aria-hidden="true" className={`-mr-1 size-4 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5.5 8 4.5 4.5L14.5 8" /></svg>
        </button>
        {open && <div id="create-menu" className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-white/10 bg-felt-900 p-2 shadow-[0_24px_60px_#000c]">
            <p className="px-3 pb-1.5 pt-1 text-xs text-muted">{t("Избери игра")}</p>
            <ul>
                {games.map(game => <li key={game.id}>
                    <a href={createHash(game.id)} onClick={() => setOpen(false)} aria-label={createLabels[game.id]}
                        className="flex min-h-12 items-center justify-between gap-3 rounded-xl px-3 transition hover:bg-gold-500/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold-400">
                        <span className="font-semibold text-ink">{gameNames[game.id]}</span>
                        <span className="text-xs text-muted">{game.hint}</span>
                    </a>
                </li>)}
            </ul>
        </div>}
    </div>;
}
