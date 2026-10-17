using BelotRoom.Game.Cards;

namespace BelotRoom.Game.Tests.Cards;

public class DeckFactoryTests
{
    [Test]
    public void CreateDeck_Returns32Cards()
    {
        var deck = DeckFactory.CreateDeck();

        Assert.That(deck.Count, Is.EqualTo(32));
    }

    [Test]
    public void CreateDeck_Returns32UniqueCards()
    {
        var deck = DeckFactory.CreateDeck();

        Assert.That(deck.Distinct().Count(), Is.EqualTo(32));
    }

    [Test]
    public void CreateShuffledDeck_ContainsEveryCard()
    {
        var originalDeck = DeckFactory.CreateDeck();
        var shuffledDeck = DeckFactory.CreateShuffledDeck();

        Assert.That(shuffledDeck.Count, Is.EqualTo(32));

        Assert.That(
            originalDeck.OrderBy(card => card.Suit)
                .ThenBy(card => card.Rank),
            Is.EqualTo(
                shuffledDeck.OrderBy(card => card.Suit)
                    .ThenBy(card => card.Rank)));
    }
}