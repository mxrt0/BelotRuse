import { useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import type { PokerSnapshot } from "../types/poker";
import { canMove, centerOf, flyChip } from "../services/motion";
import type { Point } from "../services/motion";

const over = (state: PokerSnapshot) => state.phase === "Results" || state.phase === "Complete";

/** Deals the hole cards and moves chips: player to bet, bets to the pot, the pot to its winners. Reads only public snapshots. */
export function usePokerMotion(tableRef: RefObject<HTMLElement | null>, state: PokerSnapshot) {
    const last = useRef<{ state: PokerSnapshot; bets: Map<number, Point> } | null>(null);
    useLayoutEffect(() => {
        const table = tableRef.current;
        const before = last.current;
        if (!table || before?.state === state) return;
        const at = (selector: string) => { const found = table.querySelector(selector); return found && centerOf(found); };
        const bets = new Map<number, Point>();
        for (const player of state.players) {
            const point = at(`[data-bet="${player.seat}"]`);
            if (point) bets.set(player.seat, point);
        }
        last.current = { state, bets };
        if (!before || before.state.code !== state.code || !canMove()) return;

        const newHand = before.state.handNumber !== state.handNumber;
        const pot = at("[data-pot]");
        if (!pot) return;
        if (newHand) {
            const order = [...state.players].sort((left, right) => (left.seat - state.dealerSeat + 5) % 6 - (right.seat - state.dealerSeat + 5) % 6)
                .filter(player => player.cardCount > 0);
            order.forEach((player, turn) => [...table.querySelectorAll(`[data-hole="${player.seat}"] > *`)].forEach((card, round) => {
                const to = centerOf(card);
                card.animate([
                    { transform: `translate(${pot.x - to.x}px, ${pot.y - to.y}px) scale(.6)`, opacity: 0 },
                    { opacity: 1, offset: .25 },
                    { transform: "none", opacity: 1 }
                ], { duration: 300, delay: (round * order.length + turn) * 70, easing: "cubic-bezier(.22,.75,.24,1)", fill: "backwards" });
            }));
            return;
        }

        let moved = false;
        for (const player of state.players) {
            const was = before.state.players.find(other => other.seat === player.seat);
            const stack = at(`[data-stack="${player.seat}"]`);
            if (!was || !stack) continue;
            // During the pay-out the winner's stack already holds the pot, so count what they put in.
            const paid = Math.max(0, was.chips - (player.chips - (over(state) ? player.won : 0)));
            const bet = table.querySelector(`[data-bet="${player.seat}"]`);
            const spot = bets.get(player.seat);
            if (bet && spot && paid > 0) bet.animate([
                { translate: `calc(-50% + ${stack.x - spot.x}px) ${stack.y - spot.y}px`, opacity: .4 }, { opacity: 1 }
            ], { duration: 260, easing: "ease-out" });
            else if (!bet && was.bet + paid > 0 && !over(before.state)) {
                flyChip(table, before.bets.get(player.seat) ?? stack, pot, (was.bet + paid).toLocaleString("en-US"));
                moved = true;
            }
        }
        if (over(state) && !over(before.state)) for (const player of state.players) {
            const stack = at(`[data-stack="${player.seat}"]`);
            if (player.won > 0 && stack) flyChip(table, pot, stack, `+${player.won.toLocaleString("en-US")}`, moved ? 560 : 100);
        }
    }, [tableRef, state]);
}
