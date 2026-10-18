using BelotRoom.Game.Cards;
using BelotRoom.Game.Match;
using BelotRoom.Game.Rules;
using BelotRoom.Game.Services;
using BelotRoom.Game.Tricks;
using BelotRuse.Game.Cards;
using NUnit.Framework;

namespace BelotRoom.Game.Tests.Rules;

[TestFixture]
public class PlayRulesTests
{
    private readonly PlayRules _rules = new();

    [Test]
    public void MustFollowLedSuitWhenAvailable()
    {
        var state = CreateState(
            ContractType.Hearts,
            PlayerSeat.North);

        var clubSeven = new Card(Suit.Clubs, Rank.Seven);
        var heartSeven = new Card(Suit.Hearts, Rank.Seven);

        GiveCards(state, PlayerSeat.North, clubSeven, heartSeven);

        SetTrick(state,
            new PlayedCard(
                PlayerSeat.East,
                new Card(Suit.Clubs, Rank.Ace)));

        var legalCards = _rules.GetLegalCards(
            state,
            PlayerSeat.North);

        Assert.That(legalCards, Is.EquivalentTo(new[] { clubSeven }));
    }

    [Test]
    public void MustTrumpWhenVoidAndOpponentIsWinning()
    {
        var state = CreateState(
            ContractType.Hearts,
            PlayerSeat.North);

        var heartEight = new Card(Suit.Hearts, Rank.Eight);
        var spadeSeven = new Card(Suit.Spades, Rank.Seven);

        GiveCards(state, PlayerSeat.North, heartEight, spadeSeven);

        SetTrick(state,
            new PlayedCard(
                PlayerSeat.East,
                new Card(Suit.Clubs, Rank.Ace)));

        var legalCards = _rules.GetLegalCards(
            state,
            PlayerSeat.North);

        Assert.That(legalCards, Is.EquivalentTo(new[] { heartEight }));
    }

    [Test]
    public void MayDiscardWhenPartnerIsWinning()
    {
        var state = CreateState(
            ContractType.Hearts,
            PlayerSeat.East);

        var heartJack = new Card(Suit.Hearts, Rank.Jack);
        var spadeSeven = new Card(Suit.Spades, Rank.Seven);

        GiveCards(state, PlayerSeat.East, heartJack, spadeSeven);

        SetTrick(state,
            new PlayedCard(
                PlayerSeat.West,
                new Card(Suit.Clubs, Rank.Ace)),
            new PlayedCard(
                PlayerSeat.South,
                new Card(Suit.Clubs, Rank.Seven)));

        var legalCards = _rules.GetLegalCards(
            state,
            PlayerSeat.East);

        Assert.That(
            legalCards,
            Is.EquivalentTo(new[] { heartJack, spadeSeven }));
    }

    [Test]
    public void MustOvertrumpWhenOpponentHasTrumpedAndHigherTrumpExists()
    {
        var state = CreateState(
            ContractType.Hearts,
            PlayerSeat.West);

        var heartJack = new Card(Suit.Hearts, Rank.Jack);
        var spadeSeven = new Card(Suit.Spades, Rank.Seven);

        GiveCards(state, PlayerSeat.West, heartJack, spadeSeven);

        SetTrick(state,
            new PlayedCard(
                PlayerSeat.East,
                new Card(Suit.Clubs, Rank.Ace)),
            new PlayedCard(
                PlayerSeat.North,
                new Card(Suit.Hearts, Rank.Seven)));

        var legalCards = _rules.GetLegalCards(
            state,
            PlayerSeat.West);

        Assert.That(legalCards, Is.EquivalentTo(new[] { heartJack }));
    }

    [Test]
    public void MayDiscardWhenNoHigherTrumpExists()
    {
        var state = CreateState(
            ContractType.Hearts,
            PlayerSeat.West);

        var heartEight = new Card(Suit.Hearts, Rank.Eight);
        var spadeSeven = new Card(Suit.Spades, Rank.Seven);

        GiveCards(state, PlayerSeat.West, heartEight, spadeSeven);

        SetTrick(state,
            new PlayedCard(
                PlayerSeat.East,
                new Card(Suit.Clubs, Rank.Ace)),
            new PlayedCard(
                PlayerSeat.North,
                new Card(Suit.Hearts, Rank.Nine)));

        var legalCards = _rules.GetLegalCards(
            state,
            PlayerSeat.West);

        Assert.That(
            legalCards,
            Is.EquivalentTo(new[] { heartEight, spadeSeven }));
    }

    [Test]
    public void AllTrumpRequiresOvertakingWhenPossible()
    {
        var state = CreateState(
            ContractType.AllTrump,
            PlayerSeat.North);

        var clubAce = new Card(Suit.Clubs, Rank.Ace);
        var heartSeven = new Card(Suit.Hearts, Rank.Seven);

        GiveCards(state, PlayerSeat.North, clubAce, heartSeven);

        SetTrick(state,
            new PlayedCard(
                PlayerSeat.East,
                new Card(Suit.Clubs, Rank.Seven)));

        var legalCards = _rules.GetLegalCards(
            state,
            PlayerSeat.North);

        Assert.That(legalCards, Is.EquivalentTo(new[] { clubAce }));
    }

    [Test]
    public void NoTrumpAllowsAnyCardWhenVoidInLedSuit()
    {
        var state = CreateState(
            ContractType.NoTrump,
            PlayerSeat.North);

        var heartSeven = new Card(Suit.Hearts, Rank.Seven);
        var spadeSeven = new Card(Suit.Spades, Rank.Seven);

        GiveCards(state, PlayerSeat.North, heartSeven, spadeSeven);

        SetTrick(state,
            new PlayedCard(
                PlayerSeat.East,
                new Card(Suit.Clubs, Rank.Ace)));

        var legalCards = _rules.GetLegalCards(
            state,
            PlayerSeat.North);

        Assert.That(
            legalCards,
            Is.EquivalentTo(new[] { heartSeven, spadeSeven }));
    }

    private static GameState CreateState(
        ContractType contract,
        PlayerSeat currentSeat)
    {
        var players = Enum.GetValues<PlayerSeat>()
            .Select(seat => new GamePlayer(
                Guid.NewGuid(),
                seat.ToString(),
                seat))
            .ToArray();

        var state = new GameState(
            players,
            PlayerSeat.South,
            Array.Empty<Card>());

        state.Contract = contract;
        state.Phase = GamePhase.Playing;
        state.CurrentPlayerSeat = currentSeat;

        return state;
    }

    private static void GiveCards(
        GameState state,
        PlayerSeat seat,
        params Card[] cards)
    {
        foreach (var card in cards)
        {
            state.GetPlayer(seat).AddCard(card);
        }
    }

    private static void SetTrick(
        GameState state,
        params PlayedCard[] plays)
    {
        var trick = new Trick(plays[0].Seat);

        foreach (var play in plays)
        {
            trick.AddPlay(play);
        }

        state.CurrentTrick = trick;
    }
}