import type { CardDto } from "../types/game";
import type { SantaseCall, SantaseResult } from "../types/santase";

/** Santase ranks from weakest to strongest: 9, J, Q, K, 10, A. */
const strength: Record<string, number> = { Nine: 0, Jack: 1, Queen: 2, King: 3, Ten: 4, Ace: 5 };
// Black and red alternate so neighbouring suits are easy to tell apart.
const suitOrder = ["Spades", "Hearts", "Clubs", "Diamonds"];

export const suitNames: Record<string, string> = { Clubs: "спатия", Diamonds: "каро", Hearts: "купа", Spades: "пика" };

export const sameCard = (left: CardDto, right: CardDto) => left.suit === right.suit && left.rank === right.rank;

/** The hand by suit, strongest first in each, with trumps at the right end. */
export function sortSantaseHand(cards: CardDto[], trump: string | null): CardDto[] {
    const order = (suit: string) => suit === trump ? suitOrder.length : suitOrder.indexOf(suit);
    return [...cards].sort((left, right) =>
        order(left.suit) - order(right.suit) || (strength[right.rank] ?? 0) - (strength[left.rank] ?? 0));
}

/** What the speech bubble says for a table call. */
export function callText(call: Pick<SantaseCall, "kind" | "points">): string {
    switch (call.kind) {
        case "Marriage": return call.points === 40 ? "Четирийсет" : "Двайсет";
        case "SwapNine": return "Смених деветката";
        case "Close": return "Затварям";
        case "Declare": return "Шейсет и шест";
        case "WrongDeclaration": return "Шейсет и шест?";
    }
}

/** One line on how a deal ended. closedBy is the deal's closer, if anyone closed. */
export function resultText(result: SantaseResult, names: [string, string], closedBy: number | null = null): string {
    const winner = names[result.winner];
    const loser = names[1 - result.winner];
    const points = result.gamePoints === 1 ? "1 точка" : `${result.gamePoints} точки`;
    switch (result.reason) {
        case "Declared": return `${winner} обяви 66 и взе ${points}.`;
        case "WrongDeclaration": return `${loser} обяви 66 без да ги има. ${winner} взема ${points}.`;
        case "ClosedOut": return closedBy === result.winner
            ? `${winner} затвори и стигна 66: ${points}.`
            : `${loser} затвори, но не стигна 66. ${winner} взема ${points}.`;
        case "LastTrick": return `${winner} взе последната ръка: ${points}.`;
    }
}

/** Seconds left until a server deadline, counted on the local clock from when the snapshot arrived. */
export function secondsLeft(deadlineUtc: string | null, serverTimeUtc: string, receivedAt: number, now: number): number | null {
    if (!deadlineUtc) return null;
    const left = Date.parse(deadlineUtc) - Date.parse(serverTimeUtc) - (now - receivedAt);
    return Number.isFinite(left) ? Math.max(0, left / 1000) : null;
}
