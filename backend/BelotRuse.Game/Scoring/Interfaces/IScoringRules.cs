using BelotRuse.Game.Match;

namespace BelotRuse.Game.Scoring.Interfaces;

public interface IScoringRules
{
    DealScore Calculate(
        GameState state,
        IReadOnlyCollection<ScoreBonus>? bonuses = null);
}