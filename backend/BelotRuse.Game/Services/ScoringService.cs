using BelotRoom.Game.Match;
using BelotRoom.Game.Scoring;
using BelotRoom.Game.Scoring.Interfaces;

namespace BelotRoom.Game.Services;

public sealed class ScoringService
{
    private readonly IScoringRules _scoringRules;

    public ScoringService(IScoringRules scoringRules)
    {
        _scoringRules = scoringRules;
    }

    public DealScore Score(
        GameState state,
        IReadOnlyCollection<ScoreBonus>? bonuses = null)
    {
        return _scoringRules.Calculate(state, bonuses);
    }
}