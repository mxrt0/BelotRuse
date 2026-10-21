using BelotRoom.Game.Match;
using BelotRoom.Game.Scoring;
using NUnit.Framework;

namespace BelotRoom.Game.Tests.Scoring;

[TestFixture]
public sealed class RuseScoringRulesTests
{
    private readonly RuseScoringRules _rules = new();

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