import type { RematchView } from "../services/rematch";
import type { CardDto } from "./game";

export interface PokerPlayer {
    seat: number;
    name: string;
    isHost: boolean;
    connected: boolean;
    chips: number;
    bet: number;
    folded: boolean;
    inHand: boolean;
    cardCount: number;
    cards: CardDto[];
    lastAction: string;
    won: number;
    handName: string | null;
    bestHand: CardDto[];
    combinationCards: CardDto[];
    isBot: boolean;
    /** A signed-in player's profile photo address (set by the server), or null. */
    photo?: string | null;
    /** The address of a signed-in player's page. */
    playerId?: string | null;
}

export interface PokerSnapshot {
    version: number;
    code: string;
    yourSeat: number;
    phase: "Lobby" | "Preflop" | "Flop" | "Turn" | "River" | "Results" | "Complete";
    startingChips: number;
    smallBlind: number;
    bigBlind: number;
    blindLevel: number;
    nextBlindUtc: string | null;
    nextSmallBlind: number;
    isPublic: boolean;
    roomName: string | null;
    /** Spectators have yourSeat -1 and see hole cards only at showdown. */
    isSpectator?: boolean;
    spectatorCount?: number;
    variant: "Holdem" | "Ante";
    players: PokerPlayer[];
    board: CardDto[];
    dealerSeat: number;
    actorSeat: number | null;
    pot: number;
    handNumber: number;
    toCall: number;
    canRaise: boolean;
    minimumRaiseTo: number;
    maximumRaiseTo: number;
    serverTimeUtc: string;
    deadlineUtc: string | null;
    potResults: { amount: number; winnerSeats: number[] }[];
    /** After a finished game, who wants to play again; null when a rematch isn't offered. */
    rematch?: RematchView | null;
}

export interface PokerSession {
    token: string;
    snapshot: PokerSnapshot;
}
