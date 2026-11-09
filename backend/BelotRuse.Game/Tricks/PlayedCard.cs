using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;

namespace BelotRuse.Game.Tricks;

public sealed record PlayedCard(PlayerSeat Seat, Card Card);