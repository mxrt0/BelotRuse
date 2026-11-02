namespace BelotRuse.Api.Rooms;

public sealed record AvailableAnnouncementDto(
    string Kind,
    string? Suit,
    string? StartingRank,
    string? Rank,
    int Points,
    IReadOnlyList<CardDto> Cards);