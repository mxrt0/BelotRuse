
using BelotRoom.Game.Cards;
using BelotRoom.Game.Services;
using BelotRuse.Game.Cards;
using NUnit.Framework;

namespace BelotRoom.Game.Tests.Services;

[TestFixture]
public sealed class DropCardsServiceTests
{
    private readonly DropCardsService _service = new();

    [Test]
    public void TopThreeTrumpsCanBeDroppedInAnyOrder()
    {
        Card[] hand =
        [
            new(Suit.Hearts, Rank.Jack),
            new(Suit.Hearts, Rank.Nine),
            new(Suit.Hearts, Rank.Ace)
        ];

        Card[] others =
        [
            new(Suit.Hearts, Rank.Ten),
            new(Suit.Hearts, Rank.King),
            new(Suit.Spades, Rank.Ace)
        ];

        Assert.That(
            _service.CanProveTrumpSweep(
                hand, others, Suit.Hearts),
            Is.True);
    }

    [Test]
    public void HigherOpposingTrumpPreventsDrop()
    {
        Card[] hand =
        [
            new(Suit.Hearts, Rank.Nine),
            new(Suit.Hearts, Rank.Ace)
        ];

        Card[] others =
        [
            new(Suit.Hearts, Rank.Jack),
            new(Suit.Clubs, Rank.Seven)
        ];

        Assert.That(
            _service.CanProveTrumpSweep(
                hand, others, Suit.Hearts),
            Is.False);
    }

    [Test]
    public void MixedSuitsAreNotCertifiedYet()
    {
        Card[] hand =
        [
            new(Suit.Hearts, Rank.Jack),
            new(Suit.Spades, Rank.Ace)
        ];

        Assert.That(
            _service.CanProveTrumpSweep(
                hand, Array.Empty<Card>(), Suit.Hearts),
            Is.False);
    }

    [Test]
    public void EmptyHandCannotBeDropped()
    {
        Assert.That(
            _service.CanProveTrumpSweep(
                Array.Empty<Card>(),
                Array.Empty<Card>(),
                Suit.Hearts),
            Is.False);
    }

    [Test]
    public void EveryOwnTrumpMustBeatEveryOtherTrump()
    {
        Card[] hand =
        [
            new(Suit.Hearts, Rank.Jack),
            new(Suit.Hearts, Rank.Seven)
        ];

        Card[] others =
        [
            new(Suit.Hearts, Rank.Eight)
        ];

        Assert.That(
            _service.CanProveTrumpSweep(
                hand, others, Suit.Hearts),
            Is.False);
    }
}
