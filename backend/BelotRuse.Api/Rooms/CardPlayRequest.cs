namespace BelotRuse.Api.Rooms;

public sealed record CardPlayRequest(
    string Suit,
    string Rank,
    bool AnnounceBelote = false,
    IReadOnlyList<AnnouncementRequest>? Announcements = null);