using BelotRoom.Game.Cards;
using BelotRoom.Game.Match;
using BelotRoom.Game.Scoring;
using BelotRoom.Game.Tricks;
using BelotRuse.Game.Cards;
using NUnit.Framework;

namespace BelotRoom.Game.Tests.Scoring;

[TestFixture]
public sealed class RuseScoringRulesTests
{
    private readonly RuseScoringRules _rules = new();

    [Test]
    public void FailedNoTrumpRecontraAppliesMinus80Kertik()
    {
        // North/South declared No Trump but collected fewer points.
        // The deal has 260 raw points: (100 + 160).
        // Recontra multiplies the deal by 4 and the kertik by 4.
        var result = _rules.AllocatePoints(
            contract: ContractType.NoTrump,
            contractOwnerSeat: PlayerSeat.North,
            contractMultiplier: 4,
            northSouthRawPoints: 100,
            westEastRawPoints: 160,
            isCapot: false);

        Assert.That(result.ContractMade, Is.False);
        Assert.That(result.KertikPenaltyApplied, Is.EqualTo(80));

        Assert.That(result.NorthSouthDelta, Is.EqualTo(-80));
        Assert.That(result.WestEastDelta, Is.EqualTo(104));
    }

    [Test]
    public void SuccessfulOrdinaryContractRecordsBothTeamsPoints()
    {
        var result = _rules.AllocatePoints(
            contract: ContractType.Hearts,
            contractOwnerSeat: PlayerSeat.North,
            contractMultiplier: 1,
            northSouthRawPoints: 100,
            westEastRawPoints: 62,
            isCapot: false);

        Assert.That(result.ContractMade, Is.True);
        Assert.That(result.NorthSouthDelta, Is.EqualTo(10));
        Assert.That(result.WestEastDelta, Is.EqualTo(6));
        Assert.That(result.KertikPenaltyApplied, Is.EqualTo(0));
    }

    [Test]
    public void FailedOrdinaryContractTransfersWholeDealAndAppliesKertik()
    {
        var result = _rules.AllocatePoints(
            contract: ContractType.Clubs,
            contractOwnerSeat: PlayerSeat.North,
            contractMultiplier: 1,
            northSouthRawPoints: 70,
            westEastRawPoints: 92,
            isCapot: false);

        Assert.That(result.ContractMade, Is.False);

        // 70 + 92 = 162 raw points => 16 match points.
        Assert.That(result.WestEastDelta, Is.EqualTo(16));

        // The declaring team loses a further 10 match points.
        Assert.That(result.NorthSouthDelta, Is.EqualTo(-10));
        Assert.That(result.KertikPenaltyApplied, Is.EqualTo(10));
    }

    [Test]
    public void NoTrumpCapotUnderRecontraScores176()
    {
        // Ruse No Trump capot: 440 raw points.
        // Under recontra: 440 * 4 / 10 = 176 match points.
        var result = _rules.AllocatePoints(
            contract: ContractType.NoTrump,
            contractOwnerSeat: PlayerSeat.North,
            contractMultiplier: 4,
            northSouthRawPoints: 440,
            westEastRawPoints: 0,
            isCapot: true);

        Assert.That(result.ContractMade, Is.True);
        Assert.That(result.NorthSouthDelta, Is.EqualTo(176));
        Assert.That(result.WestEastDelta, Is.EqualTo(0));
        Assert.That(result.KertikPenaltyApplied, Is.EqualTo(0));
    }

    [Test]
    public void FourAcesAreRecognizedAsBelongingToOnePlayer()
    {
        var plays = Enum.GetValues<Suit>()
            .Select(suit => new PlayedCard(
                PlayerSeat.North,
                new Card(suit, Rank.Ace)))
            .ToArray();

        var holder = RuseScoringRules.FindFourAcesHolder(plays);

        Assert.That(holder, Is.EqualTo(PlayerSeat.North));
    }

    [Test]
    public void NoTrumpCapotBonusDefaultsTo180RawPoints()
    {
        var options = new RuseScoringOptions();

        Assert.That(
            options.NoTrumpCapotBonus,
            Is.EqualTo(180));
    }
}