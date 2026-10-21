using BelotRoom.Game.Match;

namespace BelotRoom.Game.Scoring;

public sealed class MatchScoreboard
{
    private readonly RuseScoringOptions _options;

    public int NorthSouthScore { get; private set; }
    public int WestEastScore { get; private set; }

    public int PendingHangingPoints { get; private set; }

    public TeamId? Winner { get; private set; }

    public MatchScoreboard(RuseScoringOptions? options = null)
    {
        _options = options ?? new RuseScoringOptions();
    }

    public void Apply(DealScore deal)
    {
        ArgumentNullException.ThrowIfNull(deal);

        if (Winner is not null)
        {
            throw new InvalidOperationException(
                "This match has already finished.");
        }

        // Apply the deal's immediate points and any kertik penalties.
        NorthSouthScore = checked(
            NorthSouthScore + deal.NorthSouthDelta);

        WestEastScore = checked(
            WestEastScore + deal.WestEastDelta);

        if (deal.Outcome == ContractOutcome.Hanging)
        {
            // Nothing is transferred yet. Hanging points accumulate.
            PendingHangingPoints = checked(
                PendingHangingPoints + deal.HangingPointsAdded);
        }
        else if (PendingHangingPoints > 0)
        {
            // The next decisive deal determines which team receives
            // all previously hanging points.
            var winningTeam = deal.WinningTeam
                ?? throw new InvalidOperationException(
                    "A decisive deal must have a winning team.");

            AddPoints(winningTeam, PendingHangingPoints);
            PendingHangingPoints = 0;
        }

        TryDetermineWinner(deal);
    }

    private void AddPoints(TeamId team, int points)
    {
        if (team == TeamId.NorthSouth)
        {
            NorthSouthScore = checked(NorthSouthScore + points);
        }
        else
        {
            WestEastScore = checked(WestEastScore + points);
        }
    }

    private void TryDetermineWinner(DealScore deal)
    {
        // Under the Ruse rules, you only go out on a made deal.
        if (_options.OnlyMadeDealCanFinish &&
            deal.Outcome != ContractOutcome.Made)
        {
            return;
        }

        // Under the standard rule, play another deal after a capot.
        if (_options.NoExitOnCapot && deal.IsCapot)
        {
            return;
        }

        if (NorthSouthScore >= _options.WinningScore &&
            NorthSouthScore > WestEastScore)
        {
            Winner = TeamId.NorthSouth;
        }
        else if (WestEastScore >= _options.WinningScore &&
                 WestEastScore > NorthSouthScore)
        {
            Winner = TeamId.WestEast;
        }
        // If both totals are tied, the match continues.
    }
}