using BelotRuse.Game.Announcements;
using BelotRuse.Game.Match;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Scoring.Interfaces;

namespace BelotRuse.Game.Services;

public sealed class ScoringService
{
    private readonly IScoringRules _scoringRules;
    private readonly AnnouncementService _announcementService;

    public ScoringService(
        IScoringRules scoringRules,
        AnnouncementService? announcementService = null)
    {
        _scoringRules = scoringRules;

        _announcementService =
            announcementService ?? new AnnouncementService();
    }

    public DealScore Score(
        GameState state,
        IReadOnlyCollection<ScoreBonus>? bonuses = null)
    {
        // Unless explicitly supplied, resolve declarations and belotes
        // from the completed deal.
        var resolvedBonuses =
            bonuses ?? _announcementService.GetScoringBonuses(state);

        return _scoringRules.Calculate(state, resolvedBonuses);
    }
}