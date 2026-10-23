using BelotRoom.Game.Scoring;

namespace BelotRoom.Api.Rooms;

public sealed record RoomSyncSnapshot(
    long Version,
    RoomSnapshot Room,
    GameSnapshot? Game,
    BiddingSnapshot? Bidding,
    TrickSnapshot? CurrentTrick,
    IReadOnlyList<TrickSnapshot> CompletedTricks,
    IReadOnlyList<AnnouncementUpdate> Announcements,
    MatchScoreSnapshot? MatchScore,
    DealScore? LastDealScore);