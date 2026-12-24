import { useEffect } from "react";
import type { RefObject } from "react";

let keyboard = false;
if (typeof document !== "undefined") {
    document.addEventListener("keydown", () => { keyboard = true; }, true);
    document.addEventListener("pointerdown", () => { keyboard = false; }, true);
}

/**
 * A played card or a pressed bid leaves the page and takes the keyboard focus with it, so the next turn would start from
 * the top of the page. When a turn begins and nothing holds the focus, it moves to the part marked data-turn (the hand,
 * the bids; otherwise the element itself): one Tab reaches the first choice, and nothing is chosen by an Enter pressed too early.
 */
export function useTurnFocus(table: RefObject<HTMLElement | null>, choosing: boolean) {
    useEffect(() => {
        if (!choosing || !keyboard) return;
        const held = document.activeElement;
        if (held && held !== document.body && !held.matches(":disabled")) return;
        const part = table.current?.querySelector<HTMLElement>("[data-turn]") ?? table.current;
        part?.focus({ preventScroll: true });
    }, [table, choosing]);
}
