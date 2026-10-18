using BelotRoom.Game.Match;

namespace BelotRoom.Game.Scoring.Interfaces;

public interface IScoringRules
{
    DealScore Calculate(
        GameState state,
        IReadOnlyCollection<ScoreBonus>? bonuses = null);
}