import data from "../data/beloteLesson.json" with { type: "json" };
import type { CardDto } from "../types/game.ts";
import { everyText } from "./i18n.ts";

// The beginners' lesson. All of it (cards, texts, answers) is in data/beloteLesson.json, which a C# test plays through
// the game's engine (Rules/BeloteLessonTests.cs); this file only reads it.
export type LessonSeat = "South" | "East" | "North" | "West";
interface Base { title: string; text: string[] }
export interface Wrong { cards: string[]; text: string; illegal?: boolean }
export interface PlayStep extends Base {
    type: "play"; accept: string[]; others: Record<Exclude<LessonSeat, "South">, string>; winner: LessonSeat;
    announce?: string; right: string; wrong: Wrong[];
}
export interface PickStep extends Base { type: "pick"; cards: string[]; answer: string; right: string; wrong: Record<string, string> }
export interface BidStep extends Base { type: "bid"; right: string; wrong: Record<string, string> }
export interface ChoiceStep extends Base { type: "choice"; cards?: string[]; tally?: boolean; options: { label: string; right?: string; wrong?: string }[] }
export type LessonStep = (Base & { type: "info" }) | PlayStep | PickStep | BidStep | ChoiceStep;

export const lesson = everyText(data) as unknown as {
    contract: string;
    hands: Record<LessonSeat, string[]>;
    points: { trump: Record<string, number>; plain: Record<string, number>; lastTrick: number };
    score: { cards: number[]; declarations: number; belote: number; total: number[]; written: number[] };
    steps: LessonStep[];
};

const suits: Record<string, string> = { C: "Clubs", D: "Diamonds", H: "Hearts", S: "Spades" };
const ranks: Record<string, string> = { 7: "Seven", 8: "Eight", 9: "Nine", 10: "Ten", J: "Jack", Q: "Queen", K: "King", A: "Ace" };
/** "H10" → ten of hearts. */
export const cardOf = (code: string): CardDto => ({ suit: suits[code[0]], rank: ranks[code.slice(1)] });

/** What a card is worth in the lesson's contract. */
export function cardPoints(code: string): number {
    return lesson.points[suits[code[0]] === lesson.contract ? "trump" : "plain"][code.slice(1)];
}

const turn: LessonSeat[] = ["South", "East", "North", "West"];
/** Who plays when: from the leader, counter-clockwise. */
export const orderFrom = (leader: LessonSeat): LessonSeat[] => turn.map((_, index) => turn[(turn.indexOf(leader) + index) % 4]);

/** The player who starts a step's trick: whoever won the one before, and you at the start. */
export function leaderOf(index: number): LessonSeat {
    const before = lesson.steps.slice(0, index).findLast(step => step.type === "play");
    return before ? before.winner : "South";
}

/** Your cards at a step: five while bidding, then eight without the ones played. Trumps first. */
export function handAt(index: number, played: readonly string[]): string[] {
    const bid = lesson.steps.findIndex(step => step.type === "bid");
    const dealt = index <= bid ? lesson.hands.South.slice(0, 5) : lesson.hands.South;
    const order = "HSDC";
    return dealt.filter(card => !played.includes(card))
        .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]) || cardPoints(b) - cardPoints(a) || b.localeCompare(a));
}

/** Points from cards so far, [yours, theirs], with the last trick's bonus after the eighth. */
export function cardScore(finished: number, played: readonly string[]): [number, number] {
    const score: [number, number] = [0, 0];
    const plays = lesson.steps.slice(0, finished).filter(step => step.type === "play");
    plays.forEach((step, index) => {
        const cards = [played[index], ...Object.values(step.others)];
        const sum = cards.reduce((total, card) => total + cardPoints(card), index === 7 ? lesson.points.lastTrick : 0);
        score[step.winner === "South" || step.winner === "North" ? 0 : 1] += sum;
    });
    return score;
}
