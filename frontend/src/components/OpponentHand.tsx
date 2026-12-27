import type { CSSProperties } from "react";
import type { DealBatch } from "../services/dealing";
import { DEAL_REVEAL_LEAD, FLIGHT_DURATION } from "../services/dealing";
import CardBack from "./CardBack";
import { gameNames } from "../services/localization";
import { t } from "../services/i18n";

export default function OpponentHand({ seat, count, position, batch }: {
    seat: string; count: number; position: "top" | "bottom" | "left" | "right"; batch: DealBatch | null;
}) {
    if (!count) return null;
    const inward = position === "left" ? 1 : position === "right" ? -1 : 0;
    const middle = (count - 1) / 2;
    // The bottom fan (a spectator's view of South) opens upward, face-down cards standing upright.
    const upward = position === "bottom" ? -1 : 1;
    return (
        <div role="img" aria-label={t("Скрити карти — {gameNames}", { gameNames: gameNames[seat] })} data-hand-target={seat}
            className="pointer-events-none absolute inset-x-0 top-1/2 [--fan-inset:20px] [--fan-depth:28px] [--fan-spread:5px] sm:[--fan-inset:39px] sm:[--fan-depth:41px] sm:[--fan-spread:7px]">
            {Array.from({ length: count }, (_, i) => {
                const flight = batch?.flights.find(f => f.seat === seat && f.handIndex === i);
                const spread = i - middle;
                const angle = upward < 0 ? spread * 6 : 180 + (inward ? inward * (90 - spread * 6) : spread * 6);
                const style: CSSProperties = {
                    left: inward ? `calc(50% + ${inward} * (var(--fan-inset) - ${Math.abs(spread) * 2}px))`
                        : `calc(50% - ${upward * spread} * var(--fan-spread))`,
                    top: inward ? `calc(${-spread} * var(--fan-spread))` : `calc(${upward} * (var(--fan-depth) - ${Math.abs(spread) * 2}px))`,
                    transform: `translate(-50%, -50%) rotate(${angle}deg)`
                };
                return <span key={i} data-deal-slot={i} data-deal-angle={angle} className="absolute h-[78px] w-[52px] sm:h-[122px] sm:w-[83px]" style={style}>
                    <span key={flight ? batch?.id : "rest"} className={`block h-full w-full ${flight ? "dealt-card-reveal" : ""}`}
                        style={flight ? { animationDelay: `${flight.delay + FLIGHT_DURATION - DEAL_REVEAL_LEAD}ms` } : undefined}>
                        <CardBack />
                    </span>
                </span>;
            })}
        </div>
    );
}
