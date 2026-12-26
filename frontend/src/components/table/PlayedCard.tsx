import { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { CardDto } from "../../types/game";
import { canMove, centerOf, pressedFrom } from "../../services/motion";
import PlayingCard from "../PlayingCard";

/** A card landing in the trick: your own from where it lay in your hand, the others from their player's side. */
export default function PlayedCard({ card, animate, x, y, small = false }: { card: CardDto; animate: boolean; x: number; y: number; small?: boolean }) {
    const [enter] = useState(animate);
    const place = useRef<HTMLDivElement>(null);
    const face = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const from = enter ? pressedFrom(card) : null;
        if (!from || !place.current || !face.current || !canMove()) return;
        const to = centerOf(place.current);
        const scale = place.current.getBoundingClientRect().width / place.current.offsetWidth || 1;
        const flight = face.current.animate([
            { transform: `translate(${(from.x - to.x) / scale}px, ${(from.y - to.y) / scale}px) scale(${small ? 1.4 : 1})`, opacity: 1 },
            { transform: "none", opacity: 1 }
        ], { duration: 320, easing: "cubic-bezier(.22,.75,.24,1)" });
        return () => flight.cancel();
        // Only the landing moves; a new snapshot brings a new card object, not a new flight.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return <div ref={place}>
        <div ref={face} className={enter ? "trick-card-enter" : undefined} style={{ "--play-x": `${x}px`, "--play-y": `${y}px` } as CSSProperties}>
            <PlayingCard card={card} small={small} />
        </div>
    </div>;
}
