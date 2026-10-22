using BelotRoom.Game.Announcements;
using BelotRoom.Game.Cards;
using BelotRoom.Game.Match;
using BelotRoom.Game.Rules;
using BelotRoom.Game.Services;
using BelotRuse.Game.Cards;
using NUnit.Framework;

namespace BelotRoom.Game.Tests.Match;

[TestFixture]
public class TrickServiceTests
{
    [Test]
    public void PlayCard_CompletesTrickAndSetsWinnerAsNextPlayer()
    {
        var state = CreateState();

        var clubAce = new Card(Suit.Clubs, Rank.Ace);
        var clubSeven = new Card(Suit.Clubs, Rank.Seven);
        var heartSeven = new Card(Suit.Hearts, Rank.Seven);
        var clubTen = new Card(Suit.Clubs, Rank.Ten);

        GiveCards(
            state,
            PlayerSeat.East,
            clubAce,
            new Card(Suit.Spades, Rank.Seven));

        GiveCards(
            state,
            PlayerSeat.North,
            clubSeven,
            new Card(Suit.Diamonds, Rank.Seven));

        GiveCards(
            state,
            PlayerSeat.West,
            heartSeven,
            new Card(Suit.Diamonds, Rank.Eight));

        GiveCards(
            state,
            PlayerSeat.South,
            clubTen,
            new Card(Suit.Diamonds, Rank.Nine));

        var announcements = new AnnouncementService();

        var service = new TrickService(
            new PlayRules(),
            announcements);

        service.PlayCard(state, PlayerSeat.East, clubAce);
        service.PlayCard(state, PlayerSeat.North, clubSeven);
        service.PlayCard(state, PlayerSeat.West, heartSeven);

        var result = service.PlayCard(
            state,
            PlayerSeat.South,
            clubTen);

        Assert.That(result.TrickCompleted, Is.True);
        Assert.That(result.TrickWinner, Is.EqualTo(PlayerSeat.West));
        Assert.That(result.DealCompleted, Is.False);

        Assert.That(state.CompletedTricks.Count, Is.EqualTo(1));
        Assert.That(state.CurrentTrick, Is.Null);
        Assert.That(state.CurrentPlayerSeat, Is.EqualTo(PlayerSeat.West));
        Assert.That(state.Phase, Is.EqualTo(GamePhase.Playing));
    }

    private static GameState CreateState()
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

        state.Contract = ContractType.Hearts;
        state.Phase = GamePhase.Playing;
        state.CurrentPlayerSeat = PlayerSeat.East;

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
}