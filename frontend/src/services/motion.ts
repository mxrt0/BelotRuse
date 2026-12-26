import type { CardDto } from "../types/game";

/** False when the player asked the system for less movement. */
export const canMove = () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface Point { x: number; y: number }
export function centerOf(element: Element): Point {
    const box = element.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

// Where the player pressed a card, so it can fly from there once it lands on the table.
let pressed: { key: string; at: number; from: Point } | null = null;
const keyOf = (card: CardDto) => `${card.suit}:${card.rank}`;
export function rememberPress(card: CardDto, element: Element) {
    pressed = { key: keyOf(card), at: performance.now(), from: centerOf(element) };
}
export function pressedFrom(card: CardDto): Point | null {
    return pressed?.key === keyOf(card) && performance.now() - pressed.at < 3000 ? pressed.from : null;
}

/** Slides a short-lived chip label across the table. It lives outside React and removes itself. */
export function flyChip(table: HTMLElement, from: Point, to: Point, text: string, delay = 0) {
    const box = table.getBoundingClientRect();
    const chip = document.createElement("span");
    chip.setAttribute("aria-hidden", "true");
    chip.className = "chip-flight";
    chip.textContent = text;
    table.append(chip);
    const at = ({ x, y }: Point) => `translate(${x - box.left - table.clientLeft}px, ${y - box.top - table.clientTop}px) translate(-50%, -50%)`;
    const flight = chip.animate([
        { transform: at(from), opacity: 0 },
        { opacity: 1, offset: .06 },
        { transform: at(to), opacity: 1, offset: .85 },
        { transform: at(to), opacity: 0 }
    ], { duration: 460, delay, easing: "cubic-bezier(.4,0,.2,1)", fill: "backwards" });
    const remove = () => chip.remove();
    flight.onfinish = remove;
    flight.oncancel = remove;
}
