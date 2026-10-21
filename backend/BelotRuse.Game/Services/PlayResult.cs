using BelotRoom.Game.Match;

namespace BelotRoom.Game.Services;

public sealed record PlayResult(
    bool TrickCompleted,
    PlayerSeat? TrickWinner,
    bool DealCompleted);