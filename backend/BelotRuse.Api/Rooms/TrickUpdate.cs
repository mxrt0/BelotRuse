using BelotRuse.Game.Scoring;

namespace BelotRuse.Api.Rooms;

public sealed record TrickUpdate(
    string RoomCode,
    string Phase,
    string CurrentPlayerSeat,
    PlayedCardInfo LastPlay,
    TrickSnapshot? CurrentTrick,
    TrickSnapshot? CompletedTrick,
    int CompletedTrickCount,
    bool DealCompleted,
    DealScore? DealScore,
    MatchScoreSnapshot MatchScore,
    bool BeloteAnnounced);