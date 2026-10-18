using BelotRoom.Game.Cards;
using BelotRoom.Game.Match;
using BelotRuse.Game.Cards;

namespace BelotRoom.Game.Tricks;

public sealed record PlayedCard(PlayerSeat Seat, Card Card);