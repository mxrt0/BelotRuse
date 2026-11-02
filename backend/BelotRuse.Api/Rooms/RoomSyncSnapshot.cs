using BelotRuse.Game.Scoring;

namespace BelotRuse.Api.Rooms;

public sealed record RoomSyncSnapshot(
    long Version,
    string YourSeat,
    RoomSnapshot Room,
    GameSnapshot? Game,
    BiddingSnapshot? Bidding,
    TrickSnapshot? CurrentTrick,
    IReadOnlyList<TrickSnapshot> CompletedTricks,
    IReadOnlyList<AnnouncementUpdate> Announcements,
    MatchScoreSnapshot? MatchScore,
    DealScore? LastDealScore,
    LegalActionsSnapshot? LegalActions);