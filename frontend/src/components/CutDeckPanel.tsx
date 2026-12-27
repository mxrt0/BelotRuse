import { useLayoutEffect, useRef } from "react";
import type { CutOrigin } from "../services/dealing";
import SuitIcon from "./SuitIcon";
import { t } from "../services/i18n";

export default function CutDeckPanel({ yourTurn, playerName, busy, onCut, onLayout }: {
    yourTurn: boolean;
    playerName: string;
    busy: boolean;
    onCut: (position: number) => Promise<boolean>;
    onLayout: (layout: Omit<CutOrigin, "angle" | "position">) => void;
}) {
    const deck = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const cards = deck.current;
        const table = cards?.closest<HTMLElement>("[data-belote-table]");
        if (!cards || !table) return;
        const measure = () => {
            const bounds = table.getBoundingClientRect();
            const rect = cards.getBoundingClientRect();
            const card = cards.querySelector("button > span")?.getBoundingClientRect();
            const scale = bounds.width / table.offsetWidth;
            if (!card || !Number.isFinite(scale) || scale <= 0) return;
            onLayout({ x: (rect.left - bounds.left) / scale - table.clientLeft,
                y: (rect.top - bounds.top) / scale - table.clientTop,
                width: rect.width / scale, height: rect.height / scale, cardWidth: card.width / scale });
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(cards);
        observer.observe(table);
        return () => observer.disconnect();
    }, [onLayout]);
    return (
        <section tabIndex={-1} data-turn aria-label={t("Цепене на картите")} className="outline-none w-[calc(100%-132px)] max-w-lg min-w-0 sm:w-full px-2 text-center sm:px-4">
            {yourTurn && <h2 className="mb-2 text-2xl font-black uppercase tracking-wide text-[#f5b62d] drop-shadow-md sm:text-4xl">{t("ТИ ЦЕПИШ")}</h2>}
            <p role="status" title={t("{playerName} цепи картите", { playerName })} className="flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-black/20 px-2 py-2 text-base font-bold uppercase tracking-wide text-gold-400 sm:text-xl">
                <span className="min-w-0 truncate">{playerName}</span>
                <span className="shrink-0">{t("цепи картите")}</span>
            </p>
            <div ref={deck} data-cut-origin className="relative mx-auto mt-4 flex h-24 w-full max-w-sm pr-12 sm:h-40 sm:pr-20">
                {Array.from({ length: 31 }, (_, i) => (
                    <button key={i} type="button" aria-label={t("Цепене на карта {value}", { value: i + 1 })}
                        disabled={!yourTurn || busy} onClick={() => void onCut(i + 1)}
                        className="group relative h-full min-w-0 flex-1 cursor-pointer outline-none disabled:cursor-default">
                        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-12 rounded-lg border-[3px] border-[var(--back-border)] bg-[var(--back-bg)] p-1 shadow-[2px_0_3px_rgba(0,0,0,0.4)] pointer-events-none group-focus-visible:ring-2 group-focus-visible:ring-amber-300 sm:w-20 group-last:pointer-events-auto">
                            <span className="flex h-full items-center justify-center rounded border border-[var(--back-inner)] bg-[repeating-linear-gradient(45deg,var(--back-stripe)_0px,var(--back-stripe)_1px,var(--back-bg)_1px,var(--back-bg)_4px)] text-[var(--back-icon)]"><SuitIcon suit="Spades" className="h-6 w-6" /></span>
                        </span>
                    </button>
                ))}
                {yourTurn && !busy && <span aria-hidden="true" className="cut-hand pointer-events-none absolute bottom-2 left-1/2 z-40 text-4xl drop-shadow-lg">👆</span>}
            </div>
        </section>
    );
}
