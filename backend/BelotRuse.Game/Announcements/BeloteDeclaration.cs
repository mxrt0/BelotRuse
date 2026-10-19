using BelotRoom.Game.Cards;
using BelotRoom.Game.Match;
using BelotRuse.Game.Cards;

namespace BelotRoom.Game.Announcements;

public sealed record BeloteDeclaration(
    PlayerSeat Seat,
    Suit Suit);