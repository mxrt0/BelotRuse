import type { RematchView } from "../services/rematch";
import type { HouseRules, RuleSet } from "../services/ruleSets";

export interface CardDto {
    suit: string;
    rank: string;
}

/** Mirrors BelotRuse.Game.Bots.BotLevel. */
export type BotLevel = "Easy" | "Normal" | "Hard";

export interface RoomPlayerInfo {
    isBot?: boolean;
    botLevel?: BotLevel | null;
    avatar?: string;
    color?: string;
    /** A signed-in player's profile photo address (set by the server), or null. */
    photo?: string | null;
    /** A signed-in player's Belote rating (public, shown as a rank badge), or null for guests and new players. */
    rating?: number | null;
    /** The address of a signed-in player's page. */
    playerId?: string | null;
    /** A premium seat (gold frame). */
    isPremium?: boolean;
    displayName: string;
    seat: string;
    isHost: boolean;
    isConnected: boolean;
}

export interface RoomSnapshot {
    code: string;
    players: RoomPlayerInfo[];
    canStart: boolean;
    turnSeconds: number;
    isPublic: boolean;
    roomName: string | null;
    spectatorCount?: number;
    isQuick?: boolean;
    /** The weekly cup this quick table plays for ("belote-2030-01-06"), if any. */
    cupId?: string | null;
    /** "ruse" or "classic"; absent from older servers, which only played Ruse rules. */
    ruleSet?: RuleSet;
    /** The single rules the table plays; absent from older servers (the preset's defaults then). */
    houseRules?: HouseRules;
    /** True when the host changed a rule away from the preset; such matches are not rated. */
    isCustomRules?: boolean;
}

/** While looking for a quick match: how many are waiting and when bots fill the empty seats. */
export interface QuickQueueStatus {
    waiting: number;
    botsAtUtc: string;
    serverTimeUtc: string;
}

export interface RoomSession {
    room: RoomSnapshot;
    reconnectToken: string;
}

export interface GamePlayerInfo {
    displayName: string;
    seat: string;
    cardCount: number;
}

export interface GameSnapshot {
    nextDealAtUtc?: string | null;
    actionStartsUtc?: string | null;
    actionDeadlineUtc: string | null;
    serverTimeUtc: string;
    actionDurationSeconds: number;
    roomCode: string;
    yourSeat: string;
    phase: string;
    dealerSeat: string;
    currentPlayerSeat: string;
    players: GamePlayerInfo[];
    yourHand: CardDto[];
}

export interface BiddingSnapshot {
    lastActions?: Record<string, { kind: string; contract: string | null }>;
    roomCode: string;
    phase: string;
    dealerSeat: string;
    currentPlayerSeat: string;
    highestBid: string | null;
    highestBidderSeat: string | null;
    contractMultiplier: number;
    consecutivePasses: number;
    contract: string | null;
    contractOwnerSeat: string | null;
    contraSeat: string | null;
    recontraSeat: string | null;
}

export interface PlayedCardInfo {
    seat: string;
    card: CardDto;
}

export interface TrickSnapshot {
    plays: PlayedCardInfo[];
    winnerSeat: string | null;
}

export interface AnnouncementUpdate {
    roomCode: string;
    seat: string;
    kind: string;
    cards: CardDto[];
    points: number;
}

export interface MatchScoreSnapshot {
    northSouthScore: number;
    westEastScore: number;
    pendingHangingPoints: number;
    matchWinner: string | null;
}

export interface TeamScoreBreakdown {
    cardPoints: number;
    lastTrickPoints: number;
    belotePoints: number;
    announcementPoints: number;
    capotPoints: number;
    fourAcesPoints: number;
}

export interface DealScore {
    outcome: 0 | 1 | 2;
    contractTeam: 0 | 1;
    winningTeam: 0 | 1 | null;
    isCapot: boolean;
    contractMultiplier: number;
    northSouthRawPoints: number;
    westEastRawPoints: number;
    northSouthDelta: number;
    westEastDelta: number;
    northSouthKertikPenalty: number;
    westEastKertikPenalty: number;
    hangingPointsAdded: number;
    hangingPointsAwarded: number;
    northSouthBreakdown: TeamScoreBreakdown | null;
    westEastBreakdown: TeamScoreBreakdown | null;
}

export interface DealAnnouncement {
    team: 0 | 1;
    isBelote: boolean;
    points: number;
    cards: CardDto[];
    isCanceled: boolean;
}

/** Mirrors DealReviewBid: a call in order. Kind is Pass, Bid, Contra or Recontra. */
export interface DealReviewBid {
    seat: string;
    kind: string;
    contract: string | null;
}

/** Mirrors DealReview ("Последна ръка"), loaded with GetLastDeal. */
export interface DealReview {
    number: number;
    dealerSeat: string;
    contract: string;
    callerSeat: string;
    multiplier: number;
    bids: DealReviewBid[];
    tricks: TrickSnapshot[];
    announcements: DealAnnouncement[];
}

export interface DealRecord {
    number: number;
    dealerSeat: string;
    contract: string;
    callerSeat: string;
    multiplier: number;
    outcome: "Made" | "Failed" | "Hanging";
    isCapot: boolean;
    northSouthDelta: number;
    westEastDelta: number;
    northSouthKertik: number;
    westEastKertik: number;
    hangingPointsAdded: number;
    hangingPointsAwarded: number;
    hangingAwardedTo: "NorthSouth" | "WestEast" | null;
    northSouthTotal: number;
    westEastTotal: number;
    pendingHangingPoints: number;
}

export interface RoomSyncSnapshot {
    dealHistory?: DealRecord[];
    dropReveal?: { seat: string; hands: { seat: string; cards: CardDto[] }[]; endsAtUtc: string } | null;
    dealAnnouncements?: DealAnnouncement[];
    version: number;
    yourSeat: string;
    room: RoomSnapshot;
    game: GameSnapshot | null;
    bidding: BiddingSnapshot | null;
    currentTrick: TrickSnapshot | null;
    completedTricks: TrickSnapshot[];
    announcements: AnnouncementUpdate[];
    matchScore: MatchScoreSnapshot | null;
    lastDealScore: DealScore | null;
    legalActions: LegalActionsSnapshot | null;
    /** Spectators see the table from South's side, with no hand and no actions. */
    isSpectator?: boolean;
    /** Leaving now would be saved as your loss, so the table asks first. */
    leavingIsALoss?: boolean;
    /** Seats of players you blocked; their reactions stay hidden. */
    mutedSeats?: string[];
    /** After a finished match, who wants to play again; null when a rematch isn't offered. */
    rematch?: RematchView | null;
}

export interface RoomChanged {
    roomCode: string;
    version: number;
}

export interface PlayerCallout {
    roomCode: string;
    seat: string;
    kind: string;
    contract?: string | null;
    cardCount?: number | null;
    reaction?: string | null;
    version?: number | null;
}

export interface VisibleCallout {
    id: string;
    roomCode: string;
    seat: string;
    text: string;
    kind: string;
    contract?: string | null;
    version?: number | null;
    reaction?: string | null;
}

export interface AvailableAnnouncement {
    kind: "Sequence" | "FourOfAKind";
    suit: string | null;
    startingRank: string | null;
    rank: string | null;
    points: number;
    cards: CardDto[];
}

export interface LegalActionsSnapshot {
    beloteCards?: CardDto[];
    playableCards: CardDto[];
    availableBidActions: string[];
    availableContracts: string[];
    availableAnnouncements: AvailableAnnouncement[];
    canDropRemaining: boolean;
}
