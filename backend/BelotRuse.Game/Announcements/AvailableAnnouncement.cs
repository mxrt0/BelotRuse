using BelotRoom.Game.Cards;
using BelotRuse.Game.Cards;

namespace BelotRoom.Game.Announcements;

public sealed record AvailableAnnouncement(
    AnnouncementKind Kind,
    Suit? Suit,
    Rank? StartingRank,
    Rank? Rank,
    int Points,
    IReadOnlyList<Card> Cards);