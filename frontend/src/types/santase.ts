// Mirrors backend/BelotRuse.Api/Santase/SantaseSnapshot.cs (camelCase JSON). Change both sides together.
import type { RematchView } from "../services/rematch";
import type { BotLevel, CardDto } from "./game";

export type SantasePhase = "Lobby" | "Playing" | "DealOver" | "Complete";
export type SantaseDealEnd = "Declared" | "WrongDeclaration" | "ClosedOut" | "LastTrick";
export type SantaseCallKind = "Marriage" | "SwapNine" | "Close" | "Declare" | "WrongDeclaration";

export interface SantaseLegal {
    plays: CardDto[];
    marriages: string[];
    canSwapNine: boolean;
    canClose: boolean;
    canDeclare: boolean;
}

export interface SantaseTrick { leader: number; lead: CardDto; follow: CardDto; winner: number }
export interface SantaseMarriage { seat: number; suit: string; points: number }
export interface SantaseResult { winner: number; gamePoints: number; reason: SantaseDealEnd; points: number[] }
export interface SantaseCall { id: number; seat: number; kind: SantaseCallKind; suit?: string | null; points: number }

export interface SantasePlayer {
    seat: number;
    name: string;
    isHost: boolean;
    connected: boolean;
    isBot: boolean;
    botLevel: BotLevel | null;
    photo: string | null;
    rating: number | null;
    /** The address of a signed-in player's page. */
    playerId?: string | null;
    /** A premium seat (gold frame). */
    isPremium?: boolean;
    cardCount: number;
    tricksWon: number;
    /** The player's own count toward 66: only for themselves during a deal, for everyone once it is over. */
    points: number | null;
}

export interface SantaseDeal {
    dealer: number;
    trump: string;
    trumpCard: CardDto | null;
    talonCount: number;
    closedBy: number | null;
    leader: number;
    toAct: number;
    ledCard: CardDto | null;
    announcedMarriage: string | null;
    lastTrick: SantaseTrick | null;
    trickCount: number;
    marriages: SantaseMarriage[];
    yourHand: CardDto[];
    knownOpponentCards: CardDto[];
    legal: SantaseLegal | null;
    result: SantaseResult | null;
}

export interface SantaseSnapshot {
    version: number;
    code: string;
    /** 0 or 1; -1 for spectators. */
    yourSeat: number;
    phase: SantasePhase;
    players: SantasePlayer[];
    score: number[];
    winningScore: number;
    deal: SantaseDeal | null;
    history: SantaseResult[];
    winner: number | null;
    serverTimeUtc: string;
    deadlineUtc: string | null;
    turnSeconds: number;
    turnTimerChoices: number[];
    isPublic: boolean;
    roomName: string | null;
    isQuick: boolean;
    /** The weekly cup this quick table plays for, if any. */
    cupId?: string | null;
    isSpectator: boolean;
    spectatorCount: number;
    lastCall: SantaseCall | null;
    readyForNext: boolean;
    /** Leaving now loses the match, so the table asks first. */
    leavingIsALoss?: boolean;
    /** Who left, when that ended the match. */
    leftName?: string | null;
    /** Seats of players you blocked; their reactions stay hidden. */
    mutedSeats?: number[];
    /** After a finished match, who wants to play again; null when a rematch isn't offered. */
    rematch?: RematchView | null;
}

export interface SantaseSession { token: string; snapshot: SantaseSnapshot }
export interface SantaseReaction { seat: number; reaction: string }
