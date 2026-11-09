import { useLayoutEffect } from "react";
import type { RefObject } from "react";
import type { DealBatch } from "../services/dealing";
import { DEAL_REVEAL_LEAD, FLIGHT_DURATION } from "../services/dealing";
import CardBack from "./CardBack";

export default function DealAnimation({ batch, table }: { batch: DealBatch; table: RefObject<HTMLElement | null> }) {
    useLayoutEffect(() => {
        const surface = table.current;
        if (!surface || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const bounds = surface.getBoundingClientRect();
        const scale = bounds.width / surface.offsetWidth;
        if (!Number.isFinite(scale) || scale <= 0) return;
        const origin = surface.querySelector("[data-deal-origin]")?.getBoundingClientRect();
        if (!origin) return;
        const animations: Animation[] = [];
        for (const [index, flight] of batch.flights.entries()) {
            const target = surface.querySelector<HTMLElement>(`[data-hand-target="${flight.seat}"] [data-deal-slot="${flight.handIndex}"]`);
            const card = surface.querySelector<HTMLElement>(`[data-deal-flight="${index}"]`);
            if (!target || !card) continue;
            const halfWidth = card.offsetWidth / 2;
            const halfHeight = card.offsetHeight / 2;
            const startX = (origin.left + origin.width / 2 - bounds.left) / scale - surface.clientLeft - halfWidth;
            const startY = (origin.top + origin.height / 2 - bounds.top) / scale - surface.clientTop - halfHeight;
            const end = target.getBoundingClientRect();
            const x = (end.left + end.width / 2 - bounds.left) / scale - surface.clientLeft - halfWidth;
            const y = (end.top + end.height / 2 - bounds.top) / scale - surface.clientTop - halfHeight;
            const angle = target.dataset.dealAngle ?? "0";
            animations.push(card.animate([
                { opacity: 0, transform: `translate(${startX}px, ${startY}px) rotate(0deg) scale(.85)`, easing: "cubic-bezier(.35,.05,.25,1)" },
                { opacity: 1, offset: 0.14 },
                { opacity: 1, offset: 1 - DEAL_REVEAL_LEAD / FLIGHT_DURATION },
                { opacity: 0, transform: `translate(${x}px, ${y}px) rotate(${angle}deg) scale(1)` }
            ], { delay: flight.delay, duration: FLIGHT_DURATION }));
        }
        return () => animations.forEach(animation => animation.cancel());
    }, [batch, table]);

    return (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-40 overflow-hidden rounded-[inherit]">
            {batch.flights.map((flight, i) => <span key={`${flight.seat}-${flight.handIndex}`} data-deal-flight={i} className="absolute left-0 top-0 h-[100px] w-[67px] opacity-0 sm:h-[122px] sm:w-[83px]"><CardBack /></span>)}
        </div>
    );
}
