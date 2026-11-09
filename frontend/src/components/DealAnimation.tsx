import { useLayoutEffect } from "react";
import type { RefObject } from "react";
import type { DealBatch } from "../services/dealing";
import { CUT_DURATION, DEAL_REVEAL_LEAD, FLIGHT_DURATION } from "../services/dealing";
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
        if (batch.cutFrom) {
            const from = batch.cutFrom;
            const centerX = from.x + from.width / 2;
            const centerY = from.y + from.height / 2;
            const endX = (origin.left + origin.width / 2 - bounds.left) / scale - surface.clientLeft;
            const endY = (origin.top + origin.height / 2 - bounds.top) / scale - surface.clientTop;
            const endWidth = from.angle % 180 === 0 ? origin.width : origin.height;
            const endHeight = from.angle % 180 === 0 ? origin.height : origin.width;
            for (let i = 0; i < 31; i++) {
                const card = surface.querySelector<HTMLElement>(`[data-cut-flight="${i}"]`);
                if (!card) continue;
                const upper = i < from.position;
                const packet = upper ? -1 : 1;
                const layer = (i % 3) * .8;
                const transform = (x: number, y: number, angle = 0, sx = 1, sy = sx) =>
                    `translate(${x - from.cardWidth / 2}px, ${y - from.height / 2}px) rotate(${angle}deg) scale(${sx}, ${sy})`;
                animations.push(card.animate([
                    { transform: transform(from.x + from.cardWidth / 2 + i * (from.width - from.cardWidth) / 30, centerY), opacity: 1, zIndex: i },
                    { offset: .23, transform: transform(centerX + packet * 48 + layer, centerY + packet * 20), opacity: 1, zIndex: i },
                    { offset: .48, transform: transform(centerX - packet * 48 + layer, centerY + packet * 26), opacity: 1, zIndex: upper ? 32 + i : i },
                    { offset: .65, transform: transform(centerX + layer, centerY - layer), opacity: 1, zIndex: upper ? 32 + i : i },
                    { transform: transform(endX + layer, endY - layer, from.angle, endWidth / scale / from.cardWidth, endHeight / scale / from.height), opacity: 1, zIndex: upper ? 32 + i : i }
                ], { duration: CUT_DURATION, easing: "cubic-bezier(.4,0,.2,1)" }));
            }
        }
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
            {batch.cutFrom && Array.from({ length: 31 }, (_, i) => <span key={`cut-${i}`} data-cut-flight={i}
                className="absolute left-0 top-0 opacity-0" style={{ width: batch.cutFrom!.cardWidth, height: batch.cutFrom!.height }}><CardBack /></span>)}
            {batch.flights.map((flight, i) => <span key={`${flight.seat}-${flight.handIndex}`} data-deal-flight={i} className="absolute left-0 top-0 h-[78px] w-[52px] opacity-0 sm:h-[122px] sm:w-[83px]"><CardBack /></span>)}
        </div>
    );
}
