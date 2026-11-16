using BelotRuse.Game.Match;
using BelotRuse.Game.Scoring;
using NUnit.Framework;

namespace BelotRuse.Tests.Scoring;

[TestFixture]
public sealed class RuseScoringRulesTests
{
    private readonly RuseScoringRules _rules = new();

    [Test]
    public void MultipliedContractAppliesKertikToEitherLosingTeam(
        [Values] ContractType contract, [Values(2, 4)] int multiplier, [Values] TeamId winner)
    {
        var callerWins = winner == TeamId.NorthSouth;
        var loser = callerWins ? TeamId.WestEast : TeamId.NorthSouth;
        var penalty = (contract == ContractType.NoTrump ? 20 : 10) * multiplier;
        var result = _rules.AllocatePoints(contract, PlayerSeat.North, multiplier,
            callerWins ? 100 : 60, callerWins ? 60 : 100, null);

        Assert.Multiple(() =>
        {
            Assert.That(result.Outcome, Is.EqualTo(callerWins ? ContractOutcome.Made : ContractOutcome.Failed));
            Assert.That(result.WinningTeam, Is.EqualTo(winner));
            Assert.That(result.GetDelta(winner), Is.EqualTo(16 * multiplier));
            Assert.That(result.GetDelta(loser), Is.EqualTo(-penalty));
            Assert.That(result.KertikPenaltyApplied, Is.EqualTo(penalty));
        });
    }

    [Test]
    public void FailedNoTrumpRecontraAppliesMinus80Kertik()
    {
        var result = _rules.AllocatePoints(
            ContractType.NoTrump,
            PlayerSeat.North,
            4,
            100,
            160,
            null);

        Assert.That(result.Outcome, Is.EqualTo(ContractOutcome.Failed));
        Assert.That(result.NorthSouthDelta, Is.EqualTo(-80));
        Assert.That(result.WestEastDelta, Is.EqualTo(104));
        Assert.That(result.KertikPenaltyApplied, Is.EqualTo(80));
    }

    [Test]
    public void FailedNoTrumpCapotRecontraAppliesMinus160Kertik()
    {
        var result = _rules.AllocatePoints(
            ContractType.NoTrump,
            PlayerSeat.North,
            4,
            0,
            440,
            TeamId.NorthSouth);

        Assert.That(result.Outcome, Is.EqualTo(ContractOutcome.Failed));
        Assert.That(result.IsCapot, Is.True);

        Assert.That(result.WestEastDelta, Is.EqualTo(176));
        Assert.That(result.NorthSouthDelta, Is.EqualTo(-160));

        Assert.That(
            result.NorthSouthKertikPenalty,
            Is.EqualTo(160));
    }

    [TestCase(0)]
    [TestCase(50)]
    [TestCase(100)]
    public void CappedDefendersGetOnlyTheKertik(int defendingRawPoints)
    {
        var result = _rules.AllocatePoints(ContractType.AllTrump, PlayerSeat.North, 1,
            348, defendingRawPoints, TeamId.WestEast);
        Assert.That(result.NorthSouthDelta, Is.EqualTo(35));
        Assert.That(result.WestEastDelta, Is.EqualTo(-10));
        Assert.That(result.WestEastKertikPenalty, Is.EqualTo(10));
    }

    [Test]
    public void DefendersCanReach151WhenTheContractFails()
    {
        var board = new MatchScoreboard();
        board.Apply(_rules.AllocatePoints(ContractType.Clubs, PlayerSeat.West, 1, 60, 1350, null));
        Assert.That(board.Winner, Is.Null);
        board.Apply(_rules.AllocatePoints(ContractType.Clubs, PlayerSeat.North, 1, 70, 92, null));
        Assert.That(board.WestEastScore, Is.EqualTo(151));
        Assert.That(board.Winner, Is.EqualTo(TeamId.WestEast));
    }

    [Test]
    public void SuccessfulOrdinaryContractRecordsEachTeamsPoints()
    {
        var result = _rules.AllocatePoints(
            ContractType.Hearts,
            PlayerSeat.North,
            1,
            100,
            62,
            null);

        Assert.That(result.Outcome, Is.EqualTo(ContractOutcome.Made));
        Assert.That(result.NorthSouthDelta, Is.EqualTo(10));
        Assert.That(result.WestEastDelta, Is.EqualTo(6));
        Assert.That(result.KertikPenaltyApplied, Is.Zero);
    }

    [Test]
    public void FailedOrdinaryContractTransfersWholeDealAndKertik()
    {
        var result = _rules.AllocatePoints(
            ContractType.Clubs,
            PlayerSeat.North,
            1,
            70,
            92,
            null);

        Assert.That(result.Outcome, Is.EqualTo(ContractOutcome.Failed));
        Assert.That(result.NorthSouthDelta, Is.EqualTo(-10));
        Assert.That(result.WestEastDelta, Is.EqualTo(16));
        Assert.That(result.KertikPenaltyApplied, Is.EqualTo(10));
    }

    [Test]
    public void HangingWithoutContraRecordsDefendersShareAndCarriesCallersShare()
    {
        var result = _rules.AllocatePoints(
            ContractType.Clubs,
            PlayerSeat.North,
            1,
            106,
            106,
            null);

        Assert.That(result.Outcome, Is.EqualTo(ContractOutcome.Hanging));

        // Total: 212 raw points -> 21 match points.
        // The defending side records 10, and 11 hang.
        Assert.That(result.NorthSouthDelta, Is.Zero);
        Assert.That(result.WestEastDelta, Is.EqualTo(10));
        Assert.That(result.HangingPointsAdded, Is.EqualTo(11));
        Assert.That(result.KertikPenaltyApplied, Is.Zero);
    }

    [Test]
    public void HangingUnderContraCarriesTheWholeMultipliedDeal()
    {
        var result = _rules.AllocatePoints(
            ContractType.Clubs,
            PlayerSeat.North,
            2,
            81,
            81,
            null);

        Assert.That(result.Outcome, Is.EqualTo(ContractOutcome.Hanging));
        Assert.That(result.NorthSouthDelta, Is.Zero);
        Assert.That(result.WestEastDelta, Is.Zero);
        Assert.That(result.HangingPointsAdded, Is.EqualTo(32));
        Assert.That(result.KertikPenaltyApplied, Is.Zero);
    }

    [Test]
    public void HangingPointsAreAwardedToTheNextDecisiveDealsWinner()
    {
        var scoreboard = new MatchScoreboard();

        var hanging = _rules.AllocatePoints(
            ContractType.Clubs,
            PlayerSeat.North,
            1,
            106,
            106,
            null);

        scoreboard.Apply(hanging);

        Assert.That(scoreboard.WestEastScore, Is.EqualTo(10));
        Assert.That(scoreboard.PendingHangingPoints, Is.EqualTo(11));

        // The next deal is decisive: West/East win it because North/South
        // declared but collected fewer raw points.
        var nextDeal = _rules.AllocatePoints(
            ContractType.Clubs,
            PlayerSeat.North,
            1,
            70,
            92,
            null);

        scoreboard.Apply(nextDeal);

        Assert.That(scoreboard.NorthSouthScore, Is.EqualTo(-10));
        Assert.That(scoreboard.WestEastScore, Is.EqualTo(37));
        Assert.That(scoreboard.PendingHangingPoints, Is.Zero);
    }
}
