import type { CSSProperties } from "react";
import type { DealBatch } from "../services/dealing";
import { FLIGHT_DURATION } from "../services/dealing";
import CardBack from "./CardBack";

export default function OpponentHand({ seat, count, vertical = false, batch }: {
    seat: string; count: number; vertical?: boolean; batch: DealBatch | null;
}) {
    if (!count) return null;
    return (
        <div role="img" aria-label={`${seat}'s face-down hand`} data-hand-target={seat}
            data-hand-orientation={vertical ? "vertical" : "horizontal"}
            className={`pointer-events-none relative mt-2 ${vertical ? "h-24 w-12" : "h-14 w-20"}`}>
            {Array.from({ length: count }, (_, i) => {
                const middle = (count - 1) / 2;
                const flight = batch?.flights.find(f => f.seat === seat && f.handIndex === i);
                const style: CSSProperties = {
                    left: vertical ? 8 : (80 - 32 - (count - 1) * 5) / 2 + i * 5,
                    top: vertical ? i * 6 : Math.abs(i - middle) * 1.2,
                    transform: `rotate(${(vertical ? 90 : 0) + (i - middle) * 3}deg)`
                };
                return <span key={i} className="absolute h-12 w-8 transition-[left,top,transform] duration-200 motion-reduce:transition-none" style={style}>
                    <span key={flight ? `${batch!.id}-${i}` : `rest-${i}`} className={`block h-full w-full ${flight ? "dealt-card-reveal" : ""}`}
                        style={flight ? { animationDelay: `${flight.delay + FLIGHT_DURATION}ms` } : undefined}>
                        <CardBack />
                    </span>
                </span>;
            })}
        </div>
    );
}
