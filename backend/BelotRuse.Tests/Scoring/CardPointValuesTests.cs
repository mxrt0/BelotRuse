using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Scoring;
using NUnit.Framework;

namespace BelotRuse.Tests.Scoring;

[TestFixture]
public sealed class CardPointValuesTests
{
    [Test]
    public void JackOfTrumpIsWorth20()
    {
        var card = new Card(Suit.Hearts, Rank.Jack);

        var points = CardPointValues.GetPoints(
            card,
            ContractType.Hearts);

        Assert.That(points, Is.EqualTo(20));
    }

    [Test]
    public void JackOfNonTrumpIsWorth2()
    {
        var card = new Card(Suit.Clubs, Rank.Jack);

        var points = CardPointValues.GetPoints(
            card,
            ContractType.Hearts);

        Assert.That(points, Is.EqualTo(2));
    }

    [Test]
    public void NineIsWorthZeroInNoTrump()
    {
        var card = new Card(Suit.Spades, Rank.Nine);

        var points = CardPointValues.GetPoints(
            card,
            ContractType.NoTrump);

        Assert.That(points, Is.EqualTo(0));
    }

    [Test]
    public void NineIsWorth14InAllTrump()
    {
        var card = new Card(Suit.Spades, Rank.Nine);

        var points = CardPointValues.GetPoints(
            card,
            ContractType.AllTrump);

        Assert.That(points, Is.EqualTo(14));
    }
}