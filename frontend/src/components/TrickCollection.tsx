import { useLayoutEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";
import { playCollectSound } from "../services/sound";
import { t } from "../services/i18n";

export default function TrickCollection({ winner, trickNumber, table, final, onFinished, children }: {
    winner?: string;
    trickNumber?: number;
    table: RefObject<HTMLElement | null>;
    final: boolean;
    onFinished: () => void;
    children: ReactNode;
}) {
    const pile = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        if (!winner) return;
        const surface = table.current;
        const cards = pile.current;
        const avatar = surface?.querySelector(`[data-player-seat="${winner}"]`);
        // The last trick stays in view longer, because the result covers the table next.
        const rest = final ? 1650 : 850;
        let animation: Animation | undefined;
        if (surface && cards && avatar && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            const start = cards.getBoundingClientRect();
            const end = avatar.getBoundingClientRect();
            const scale = surface.getBoundingClientRect().width / surface.offsetWidth;
            const x = (end.left + end.width / 2 - start.left - start.width / 2) / scale;
            const y = (end.top + end.height / 2 - start.top - start.height / 2) / scale;
            animation = cards.animate([
                { transform: "translate(0, 0) scale(1)", opacity: 1 },
                { transform: `translate(${x}px, ${y}px) scale(.22)`, opacity: 0 }
            ], { delay: rest, duration: 650, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" });
        }
        const timer = window.setTimeout(onFinished, final ? 2300 : 1500);
        // The sweep sound starts with the slide toward the winner.
        const sweep = window.setTimeout(playCollectSound, rest);
        return () => {
            animation?.cancel();
            window.clearTimeout(timer);
            window.clearTimeout(sweep);
        };
    }, [winner, trickNumber, table, final, onFinished]);

    return <div ref={pile} aria-label={winner ? t("Прибиране на ръката") : undefined}>{children}</div>;
}
