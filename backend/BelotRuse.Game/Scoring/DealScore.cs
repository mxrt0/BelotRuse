using BelotRuse.Game.Match;

namespace BelotRuse.Game.Scoring;

public sealed record DealScore(
    ContractOutcome Outcome,
    TeamId ContractTeam,
    TeamId? WinningTeam,
    bool IsCapot,
    int ContractMultiplier,
    int NorthSouthRawPoints,
    int WestEastRawPoints,
    int NorthSouthDelta,
    int WestEastDelta,
    int NorthSouthKertikPenalty,
    int WestEastKertikPenalty,
    int HangingPointsAdded)
{
    public TeamScoreBreakdown? NorthSouthBreakdown { get; init; }
    public TeamScoreBreakdown? WestEastBreakdown { get; init; }
    public int HangingPointsAwarded { get; init; }

    public bool ContractMade => Outcome == ContractOutcome.Made;

    // Penalties are positive magnitudes; the score deltas include
    // the corresponding negative amounts.
    public int KertikPenaltyApplied =>
        NorthSouthKertikPenalty + WestEastKertikPenalty;

    public int GetDelta(TeamId team)
    {
        return team switch
        {
            TeamId.NorthSouth => NorthSouthDelta,
            TeamId.WestEast => WestEastDelta,
            _ => throw new ArgumentOutOfRangeException(nameof(team))
        };
    }
}
