using BelotRuse.Game.Match;

namespace BelotRuse.Game.Services;

public sealed record PlayResult(
    bool TrickCompleted,
    PlayerSeat? TrickWinner,
    bool DealCompleted);