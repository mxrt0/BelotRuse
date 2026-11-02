using BelotRuse.Game.Cards;

namespace BelotRuse.Game.Announcements;

public sealed record AvailableAnnouncement(
    AnnouncementKind Kind,
    Suit? Suit,
    Rank? StartingRank,
    Rank? Rank,
    int Points,
    IReadOnlyList<Card> Cards);