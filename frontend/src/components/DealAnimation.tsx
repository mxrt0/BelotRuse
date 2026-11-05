import { useEffect } from "react";
import type { RefObject } from "react";
import type { DealBatch } from "../services/dealing";
import { FLIGHT_DURATION } from "../services/dealing";
import CardBack from "./CardBack";

export default function DealAnimation({ batch, table }: { batch: DealBatch; table: RefObject<HTMLElement | null> }) {
    useEffect(() => {
        const surface = table.current;
        if (!surface || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const bounds = surface.getBoundingClientRect();
        const origin = surface.querySelector("[data-deal-origin]")!.getBoundingClientRect();
        const startX = origin.left + origin.width / 2 - bounds.left - 16;
        const startY = origin.top + origin.height / 2 - bounds.top - 24;
        const animations: Animation[] = [];
        for (const [index, flight] of batch.flights.entries()) {
            const target = surface.querySelector(`[data-hand-target="${flight.seat}"]`);
            const card = surface.querySelector(`[data-deal-flight="${index}"]`);
            if (!target || !card) continue;
            const end = target.getBoundingClientRect();
            const x = end.left + end.width / 2 - bounds.left - 16;
            const y = end.top + end.height / 2 - bounds.top - 24;
            const angle = target.getAttribute("data-hand-orientation") === "vertical" ? (x < startX ? -90 : 90) : 0;
            animations.push(card.animate([
                { opacity: 0, transform: `translate(${startX}px, ${startY}px) rotate(0deg) scale(.85)` },
                { opacity: 1, offset: 0.12 },
                { opacity: 1, offset: 0.88 },
                { opacity: 0, transform: `translate(${x}px, ${y}px) rotate(${angle}deg) scale(1)` }
            ], { delay: flight.delay, duration: FLIGHT_DURATION, easing: "cubic-bezier(.2,.65,.3,1)", fill: "none" }));
        }
        return () => animations.forEach(animation => animation.cancel());
    }, [batch, table]);

    return (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-40 overflow-hidden rounded-[inherit]">
            {batch.flights.map((flight, i) => <span key={`${flight.seat}-${flight.handIndex}`} data-deal-flight={i} className="absolute left-0 top-0 h-12 w-8 opacity-0"><CardBack /></span>)}
        </div>
    );
}
