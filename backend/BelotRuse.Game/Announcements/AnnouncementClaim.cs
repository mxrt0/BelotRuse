using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;

namespace BelotRuse.Game.Announcements;

public sealed record AnnouncementClaim(
    PlayerSeat Seat,
    AnnouncementKind Kind,
    IReadOnlyList<Card> Cards,
    int Points);