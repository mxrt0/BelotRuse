using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using NUnit.Framework;

namespace BelotRuse.Tests.Rules;

[TestFixture]
public class CardRulesTests
{
    [Test]
    public void HigherTrumpBeatsLowerTrumpWhenAnotherSuitWasLed()
    {
        var jack = new Card(Suit.Hearts, Rank.Jack);
        var seven = new Card(Suit.Hearts, Rank.Seven);

        Assert.That(
            CardRules.Beats(
                jack,
                seven,
                Suit.Clubs,
                ContractType.Hearts),
            Is.True);
    }

    [Test]
    public void NonTrumpCannotBeatTrump()
    {
        var spadeSeven = new Card(Suit.Spades, Rank.Seven);
        var heartSeven = new Card(Suit.Hearts, Rank.Seven);

        Assert.That(
            CardRules.Beats(
                spadeSeven,
                heartSeven,
                Suit.Clubs,
                ContractType.Hearts),
            Is.False);
    }
}