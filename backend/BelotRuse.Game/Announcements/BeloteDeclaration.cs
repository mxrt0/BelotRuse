using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;

namespace BelotRuse.Game.Announcements;

public sealed record BeloteDeclaration(
    PlayerSeat Seat,
    Suit Suit);