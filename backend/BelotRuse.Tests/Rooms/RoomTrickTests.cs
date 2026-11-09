using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using NUnit.Framework;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class RoomTrickTests
{
    private RoomManager _manager = null!;

    private readonly Dictionary<string, string> _connections = new()
    {
        ["North"] = "conn-1",
        ["West"] = "conn-2",
        ["South"] = "conn-3",
        ["East"] = "conn-4"
    };

    [SetUp]
    public void SetUp()
    {
        var dealService = new DealService();
        var biddingService = new BiddingService(dealService);
        var announcements = new AnnouncementService();
        var options = new RuseScoringOptions();

        var trickService = new TrickService(
            new PlayRules(),
            announcements);

        _manager = new RoomManager(
            dealService,
            biddingService,
            trickService,
            new ScoringService(
                new RuseScoringRules(options),
                announcements),
            announcements,
            new DropCardsService(),
            options);

        var room = _manager.CreateRoom("conn-1", "North");

        _manager.JoinRoom("conn-2", room.Code, "West");
        _manager.JoinRoom("conn-3", room.Code, "South");
        _manager.JoinRoom("conn-4", room.Code, "East");

        _manager.StartGameAfterCut("conn-1");

        // West bids Hearts. Three subsequent passes accept it.
        _manager.SubmitBid(
            "conn-2",
            new BidRequest("Bid", "Hearts"));

        _manager.SubmitBid("conn-3", new BidRequest("Pass"));
        _manager.SubmitBid("conn-4", new BidRequest("Pass"));
        _manager.SubmitBid("conn-1", new BidRequest("Pass"));
    }

    [Test]
    public void WrongPlayerCannotPlay()
    {
        var north = _manager.GetMyGame("conn-1");
        var card = north.YourHand[0];

        // North is not the starting player.
        Assert.Throws<InvalidOperationException>(() =>
            _manager.SubmitCard(
                "conn-1",
                new CardPlayRequest(card.Suit, card.Rank)));
    }

    [Test]
    public void CannotPlayCardNotInHand()
    {
        var west = _manager.GetMyGame("conn-2");

        var allSuits = new[]
        {
            "Clubs", "Diamonds", "Hearts", "Spades"
        };

        var allRanks = new[]
        {
            "Seven", "Eight", "Nine", "Ten",
            "Jack", "Queen", "King", "Ace"
        };

        var missingCard = (
            from suit in allSuits
            from rank in allRanks
            where !west.YourHand.Any(
                card => card.Suit == suit && card.Rank == rank)
            select new CardPlayRequest(suit, rank)
        ).First();

        Assert.Throws<InvalidOperationException>(() =>
            _manager.SubmitCard("conn-2", missingCard));

        // An invalid move should not remove cards or advance the turn.
        var after = _manager.GetMyGame("conn-2");

        Assert.That(after.YourHand, Has.Count.EqualTo(8));
        Assert.That(after.CurrentPlayerSeat, Is.EqualTo("West"));
    }

    [Test]
    public void FirstCardStartsTrickAndUpdatesPrivateHand()
    {
        var west = _manager.GetMyGame("conn-2");
        var firstCard = west.YourHand[0];

        var result = _manager.SubmitCard(
            "conn-2",
            new CardPlayRequest(
                firstCard.Suit,
                firstCard.Rank));

        Assert.Multiple(() =>
        {
            Assert.That(result.PublicState.Phase,
                Is.EqualTo("Playing"));

            Assert.That(result.PublicState.CurrentTrick,
                Is.Not.Null);

            Assert.That(result.PublicState.CurrentTrick!.Plays,
                Has.Count.EqualTo(1));

            Assert.That(result.PublicState.CompletedTrick,
                Is.Null);

            Assert.That(result.PrivateSnapshot.YourHand,
                Has.Count.EqualTo(7));

            Assert.That(result.PublicState.CurrentPlayerSeat,
                Is.EqualTo("South"));
        });
    }

    [Test]
    public void CompletingAllEightTricksTriggersScoring()
    {
        CardPlaySubmissionResult? lastResult = null;

        for (var i = 0; i < 32; i++)
        {
            // The authoritative server determines whose turn it is.
            // This test cycles through connection IDs to find that player.
            var currentSeat = lastResult?.PublicState.CurrentPlayerSeat
                ?? "West";

            var connectionId = _connections[currentSeat];
            var privateState = _manager.GetMyGame(connectionId);

            // Choose a legal card by attempting cards in the current
            // private hand. Illegal attempts must not mutate game state.
            CardPlaySubmissionResult? successfulPlay = null;

            foreach (var card in privateState.YourHand)
            {
                try
                {
                    successfulPlay = _manager.SubmitCard(
                        connectionId,
                        new CardPlayRequest(card.Suit, card.Rank));

                    break;
                }
                catch (InvalidOperationException)
                {
                    // This card is not legal in the current trick.
                }
            }

            Assert.That(
                successfulPlay,
                Is.Not.Null,
                $"No legal card found on play {i + 1}.");

            lastResult = successfulPlay;
        }

        Assert.That(lastResult, Is.Not.Null);

        Assert.Multiple(() =>
        {
            Assert.That(lastResult!.PublicState.DealCompleted, Is.True);
            Assert.That(lastResult.PublicState.Phase, Is.EqualTo("Scoring"));
            Assert.That(lastResult.PublicState.CompletedTrickCount,
                Is.EqualTo(8));

            Assert.That(lastResult.PublicState.DealScore, Is.Not.Null);
            Assert.That(lastResult.PublicState.CompletedTrick, Is.Not.Null);
        });

        foreach (var connectionId in _connections.Values)
        {
            var snapshot = _manager.GetMyGame(connectionId);

            Assert.That(snapshot.YourHand, Is.Empty);
        }

        // A second scoring attempt through another card play is impossible.
        Assert.Throws<InvalidOperationException>(() =>
            _manager.SubmitCard(
                "conn-2",
                new CardPlayRequest("Hearts", "Ace")));
    }

    [Test]
    public void DebugFirstCard()
    {
        var west = _manager.GetMyGame("conn-2");
        var card = west.YourHand[0];

        try
        {
            _manager.SubmitCard(
                "conn-2",
                new CardPlayRequest(card.Suit, card.Rank));
        }
        catch (Exception ex)
        {
            TestContext.Out.WriteLine(ex.ToString());
            throw;
        }
    }
}