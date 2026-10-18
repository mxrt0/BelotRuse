using BelotRoom.Game.Match;

namespace BelotRoom.Game.Scoring;

public sealed record ScoreBonus(
    string Code,
    PlayerSeat AwardedToSeat,
    int Points);