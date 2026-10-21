using BelotRoom.Game.Cards;
using BelotRoom.Game.Match;
using BelotRuse.Game.Cards;

namespace BelotRoom.Game.Announcements;

public sealed record AnnouncementClaim(
    PlayerSeat Seat,
    AnnouncementKind Kind,
    IReadOnlyList<Card> Cards,
    int Points);