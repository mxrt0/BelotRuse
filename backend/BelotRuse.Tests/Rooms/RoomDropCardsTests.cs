using System.Reflection;
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Cards;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class RoomDropCardsTests
{
    private RoomManager _manager = null!;
    private GameState _state = null!;
    private readonly DropSimulation _simulation = new();

    [SetUp]
    public void SetUp()
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        var options = new RuseScoringOptions();
        _manager = new RoomManager(deals, new BiddingService(deals),
            new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(options), announcements),
            announcements, new DropCardsService(), options);
        var room = _manager.CreateRoom("North", "North");
        foreach (var seat in new[] { "West", "South", "East" })
            _manager.JoinRoom(seat, room.Code, seat);
        _manager.StartGame("North");
        _manager.SubmitBid("West", new BidRequest("Bid", "Hearts"));
        foreach (var seat in new[] { "South", "East", "North" })
            _manager.SubmitBid(seat, new BidRequest("Pass", null));

        // Arrange a deterministic full 32-card deal without changing production dealing.
        var games = (Dictionary<string, GameState>)typeof(RoomManager)
            .GetField("_games", BindingFlags.Instance | BindingFlags.NonPublic)!
            .GetValue(_manager)!;
        _state = games[room.Code];
        Suit[] suits = [Suit.Spades, Suit.Hearts, Suit.Clubs, Suit.Diamonds];
        foreach (var player in _state.Players)
        {
            player.ClearHand();
            foreach (var rank in Enum.GetValues<Rank>())
                player.AddCard(new Card(suits[(int)player.Seat], rank));
        }
    }

    [Test]
    public void DropFinishesAllTricksAndMatchesNormalScoringIncludingBelote()
    {
        Assert.That(_manager.SyncRoom("West").LegalActions!.CanDropRemaining, Is.False);
        PlayFirstTrick();
        var before = _manager.SyncRoom("West");
        Assert.That(before.LegalActions!.CanDropRemaining, Is.True);
        Assert.That(_manager.SyncRoom("North").LegalActions!.CanDropRemaining, Is.False);

        var manual = _simulation.Clone(_state);
        while (manual.Phase == GamePhase.Playing)
        {
            var seat = manual.CurrentPlayerSeat;
            _simulation.PlayCard(manual, seat, _simulation.GetLegalCards(manual, seat)[0]);
        }
        var expected = new ScoringService(new RuseScoringRules()).Score(manual);

        _manager.DropRemaining("West");
        var after = _manager.SyncRoom("West");

        Assert.Multiple(() =>
        {
            Assert.That(after.Game!.Phase, Is.EqualTo("Scoring"));
            Assert.That(after.CompletedTricks, Has.Count.EqualTo(8));
            Assert.That(after.CompletedTricks.All(trick => trick.WinnerSeat == "West"), Is.True);
            Assert.That(after.CompletedTricks.SelectMany(trick => trick.Plays)
                .Select(play => play.Card).Distinct().Count(), Is.EqualTo(32));
            Assert.That(_state.Players.All(player => player.Hand.Count == 0), Is.True);
            Assert.That(after.LastDealScore, Is.EqualTo(expected));
            Assert.That(after.Version, Is.EqualTo(before.Version + 28));
            Assert.That(after.LegalActions!.CanDropRemaining, Is.False);
        });
        Assert.Throws<InvalidOperationException>(() => _manager.DropRemaining("West"));
        Assert.That(_manager.SyncRoom("West").Version, Is.EqualTo(after.Version));
    }

    [Test]
    public void DisconnectDisablesDropAndRejectedDropDoesNotChangeState()
    {
        PlayFirstTrick();
        _manager.Disconnect("North");
        var before = _manager.SyncRoom("West");
        Assert.That(before.LegalActions!.CanDropRemaining, Is.False);
        Assert.Throws<InvalidOperationException>(() => _manager.DropRemaining("West"));
        var after = _manager.SyncRoom("West");
        Assert.That(after.Version, Is.EqualTo(before.Version));
        Assert.That(after.CompletedTricks, Has.Count.EqualTo(1));
        Assert.That(after.Game!.YourHand, Has.Count.EqualTo(7));
    }

    [Test]
    public void OffTurnDropIsRejectedWithoutPlayingAnyCards()
    {
        PlayFirstTrick();
        var before = _manager.SyncRoom("North");
        Assert.Throws<InvalidOperationException>(() => _manager.DropRemaining("North"));
        Assert.That(_manager.SyncRoom("North").Version, Is.EqualTo(before.Version));
        Assert.That(_state.CompletedTricks, Has.Count.EqualTo(1));
    }

    private void PlayFirstTrick()
    {
        _manager.SubmitCard("West", new CardPlayRequest("Hearts", "Queen", true));
        foreach (var seat in new[] { "South", "East", "North" })
        {
            var card = _manager.SyncRoom(seat).LegalActions!.PlayableCards[0];
            _manager.SubmitCard(seat, new CardPlayRequest(card.Suit, card.Rank));
        }
    }
}
