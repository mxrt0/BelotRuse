using BelotRuse.Game.Match;

namespace BelotRuse.Game.Scoring;

public sealed record ScoreBonus(
    string Code,
    PlayerSeat AwardedToSeat,
    int Points);