namespace BelotRoom.Api.Rooms;

public sealed record MatchScoreSnapshot(
    int NorthSouthScore,
    int WestEastScore,
    int PendingHangingPoints,
    string? MatchWinner);