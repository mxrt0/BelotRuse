namespace BelotRuse.Api.Rooms;

public sealed record AnnouncementRequest(
    string Kind,
    string? Suit = null,
    string? StartingRank = null,
    string? Rank = null);