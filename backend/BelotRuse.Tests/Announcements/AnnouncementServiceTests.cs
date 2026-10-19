using BelotRoom.Game.Announcements;
using BelotRoom.Game.Cards;
using BelotRoom.Game.Match;
using BelotRoom.Game.Scoring;
using BelotRuse.Game.Cards;
using NUnit.Framework;

namespace BelotRoom.Game.Tests.Announcements;

[TestFixture]
public sealed class AnnouncementServiceTests
{
    [Test]
    public void WinningTeamGetsAllItsSequenceBonuses()
    {
        var northTierce = Claim(
            PlayerSeat.North,
            AnnouncementKind.Sequence,
            Suit.Hearts,
            [Rank.Seven, Rank.Eight, Rank.Nine],
            20);

        var northQuarte = Claim(
            PlayerSeat.North,
            AnnouncementKind.Sequence,
            Suit.Clubs,
            [Rank.Ten, Rank.Jack, Rank.Queen, Rank.King],
            50);

        var westTierce = Claim(
            PlayerSeat.West,
            AnnouncementKind.Sequence,
            Suit.Hearts,
            [Rank.Jack, Rank.Queen, Rank.King],
            20);

        var bonuses = AnnouncementService.ResolveScoringBonuses(
            ContractType.Hearts,
            [northTierce, northQuarte, westTierce],
            Array.Empty<BeloteDeclaration>());

        Assert.That(bonuses.Sum(bonus => bonus.Points), Is.EqualTo(70));
        Assert.That(
            bonuses.All(bonus =>
                bonus.AwardedToSeat.GetTeam() == TeamId.NorthSouth),
            Is.True);
    }

    [Test]
    public void EqualStrongestSequencesCancelSequenceBonuses()
    {
        var northTierce = Claim(
            PlayerSeat.North,
            AnnouncementKind.Sequence,
            Suit.Hearts,
            [Rank.Seven, Rank.Eight, Rank.Nine],
            20);

        var westTierce = Claim(
            PlayerSeat.West,
            AnnouncementKind.Sequence,
            Suit.Clubs,
            [Rank.Seven, Rank.Eight, Rank.Nine],
            20);

        var bonuses = AnnouncementService.ResolveScoringBonuses(
            ContractType.Hearts,
            [northTierce, westTierce],
            Array.Empty<BeloteDeclaration>());

        Assert.That(
            bonuses.Any(bonus => bonus.Code.StartsWith("sequence:")),
            Is.False);
    }

    [Test]
    public void BeloteBonusDoesNotCompeteWithSequenceBonuses()
    {
        var northTierce = Claim(
            PlayerSeat.North,
            AnnouncementKind.Sequence,
            Suit.Hearts,
            [Rank.Seven, Rank.Eight, Rank.Nine],
            20);

        var westTierce = Claim(
            PlayerSeat.West,
            AnnouncementKind.Sequence,
            Suit.Clubs,
            [Rank.Seven, Rank.Eight, Rank.Nine],
            20);

        var belote = new BeloteDeclaration(
            PlayerSeat.North,
            Suit.Hearts);

        var bonuses = AnnouncementService.ResolveScoringBonuses(
            ContractType.Hearts,
            [northTierce, westTierce],
            [belote]);

        Assert.That(bonuses.Sum(bonus => bonus.Points), Is.EqualTo(20));
        Assert.That(bonuses.Single().Code, Does.StartWith("belote:"));
    }

    [Test]
    public void FourOfAKindIsComparedSeparatelyFromSequences()
    {
        var northQueens = FourOfAKind(
            PlayerSeat.North,
            Rank.Queen);

        var westAces = FourOfAKind(
            PlayerSeat.West,
            Rank.Ace);

        var northTierce = Claim(
            PlayerSeat.North,
            AnnouncementKind.Sequence,
            Suit.Hearts,
            [Rank.Seven, Rank.Eight, Rank.Nine],
            20);

        var bonuses = AnnouncementService.ResolveScoringBonuses(
            ContractType.Hearts,
            [northQueens, westAces, northTierce],
            Array.Empty<BeloteDeclaration>());

        // North/South wins the sequence competition (20).
        // West/East wins the carré competition (100).
        Assert.That(bonuses.Sum(bonus => bonus.Points), Is.EqualTo(120));

        Assert.That(
            bonuses.Any(bonus =>
                bonus.AwardedToSeat == PlayerSeat.West &&
                bonus.Points == 100),
            Is.True);

        Assert.That(
            bonuses.Any(bonus =>
                bonus.AwardedToSeat == PlayerSeat.North &&
                bonus.Points == 20),
            Is.True);
    }

    [Test]
    public void NoTrumpDoesNotAwardSequenceOrBeloteBonuses()
    {
        var tierce = Claim(
            PlayerSeat.North,
            AnnouncementKind.Sequence,
            Suit.Hearts,
            [Rank.Seven, Rank.Eight, Rank.Nine],
            20);

        var belote = new BeloteDeclaration(
            PlayerSeat.North,
            Suit.Hearts);

        var bonuses = AnnouncementService.ResolveScoringBonuses(
            ContractType.NoTrump,
            [tierce],
            [belote]);

        Assert.That(bonuses, Is.Empty);
    }

    private static AnnouncementClaim Claim(
        PlayerSeat seat,
        AnnouncementKind kind,
        Suit suit,
        Rank[] ranks,
        int points)
    {
        var cards = ranks
            .Select(rank => new Card(suit, rank))
            .ToArray();

        return new AnnouncementClaim(
            seat,
            kind,
            Array.AsReadOnly(cards),
            points);
    }

    private static AnnouncementClaim FourOfAKind(
        PlayerSeat seat,
        Rank rank)
    {
        var cards = Enum.GetValues<Suit>()
            .Select(suit => new Card(suit, rank))
            .ToArray();

        var points = rank switch
        {
            Rank.Jack => 200,
            Rank.Nine => 150,
            _ => 100
        };

        return new AnnouncementClaim(
            seat,
            AnnouncementKind.FourOfAKind,
            Array.AsReadOnly(cards),
            points);
    }
}