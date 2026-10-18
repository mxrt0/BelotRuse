using BelotRoom.Game.Match;

namespace BelotRoom.Game.Scoring;

public sealed record DealScore(
    TeamId ContractTeam,
    bool ContractMade,
    bool IsCapot,
    int ContractMultiplier,
    int NorthSouthRawPoints,
    int WestEastRawPoints,
    int NorthSouthDelta,
    int WestEastDelta,
    int KertikPenaltyApplied)
{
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