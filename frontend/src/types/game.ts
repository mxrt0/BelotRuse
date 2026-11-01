export interface CardDto {
    suit: string;
    rank: string;
}

export interface RoomPlayerInfo {
    displayName: string;
    seat: string;
    isHost: boolean;
    isConnected: boolean;
}

export interface RoomSnapshot {
    code: string;
    players: RoomPlayerInfo[];
    canStart: boolean;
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
    roomCode: string;
    yourSeat: string;
    phase: string;
    dealerSeat: string;
    currentPlayerSeat: string;
    players: GamePlayerInfo[];
    yourHand: CardDto[];
}

export interface BiddingSnapshot {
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

export interface RoomSyncSnapshot {
    version: number;
    yourSeat: string;
    room: RoomSnapshot;
    game: GameSnapshot | null;
    bidding: BiddingSnapshot | null;
    currentTrick: TrickSnapshot | null;
    completedTricks: TrickSnapshot[];
    announcements: AnnouncementUpdate[];
    matchScore: MatchScoreSnapshot | null;
    lastDealScore: unknown | null;
    legalActions: LegalActionsSnapshot | null;
}

export interface RoomChanged {
    roomCode: string;
    version: number;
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
    playableCards: CardDto[];
    availableBidActions: string[];
    availableContracts: string[];
    availableAnnouncements: AvailableAnnouncement[];
    canDropRemaining: boolean;
}