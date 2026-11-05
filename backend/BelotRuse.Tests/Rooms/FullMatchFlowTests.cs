
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using NUnit.Framework;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class FullMatchFlowTests
{
    private RoomManager _manager = null!;

    private const string North = "conn-north";
    private const string West = "conn-west";
    private const string South = "conn-south";
    private const string East = "conn-east";

    private static readonly string[] Seats =
    [
        "North", "West", "South", "East"
    ];

    private Dictionary<string, string> _connections = null!;

    [SetUp]
    public void SetUp()
    {
        _connections = new Dictionary<string, string>
        {
            ["North"] = North,
            ["West"] = West,
            ["South"] = South,
            ["East"] = East
        };

        var deals = new DealService();
        var bids = new BiddingService(deals);
        var announcements = new AnnouncementService();
        var options = new RuseScoringOptions();

        _manager = new RoomManager(
            deals,
            bids,
            new TrickService(new PlayRules(), announcements),
            new ScoringService(
                new RuseScoringRules(options),
                announcements),
            announcements,
            new DropCardsService(),
            options);

        var room = _manager.CreateRoom(North, "North");

        _manager.JoinRoom(West, room.Code, "West");
        _manager.JoinRoom(South, room.Code, "South");
        _manager.JoinRoom(East, room.Code, "East");

        _manager.StartGameAfterCut(North);
    }

    [Test]
    public void FullDealPlaysExactly32CardsAndScoresOnce()
    {
        AcceptContract();

        var result = FinishDeal();

        Assert.Multiple(() =>
        {
            Assert.That(result.PublicState.DealCompleted, Is.True);
            Assert.That(result.PublicState.Phase, Is.EqualTo("Scoring"));
            Assert.That(result.PublicState.CompletedTrickCount,
                Is.EqualTo(8));
            Assert.That(result.PublicState.DealScore, Is.Not.Null);
        });

        var sync = _manager.SyncRoom(North);

        Assert.That(sync.CompletedTricks, Has.Count.EqualTo(8));

        foreach (var trick in sync.CompletedTricks)
        {
            Assert.Multiple(() =>
            {
                Assert.That(trick.Plays, Has.Count.EqualTo(4));
                Assert.That(trick.WinnerSeat, Is.Not.Null);
            });
        }

        var allCards = sync.CompletedTricks
            .SelectMany(trick => trick.Plays)
            .Select(play => play.Card)
            .ToArray();

        Assert.That(allCards, Has.Length.EqualTo(32));
        Assert.That(allCards.Distinct(), Has.Exactly(32).Items);

        foreach (var connectionId in _connections.Values)
        {
            Assert.That(
                _manager.GetMyGame(connectionId).YourHand,
                Is.Empty);
        }
    }

    [Test]
    public void IllegalCardAttemptDoesNotChangeStateOrVersion()
    {
        AcceptContract();

        var before = _manager.SyncRoom(North);

        // West starts the deal, so North cannot play.
        var card = before.Game!.YourHand[0];

        Assert.Throws<InvalidOperationException>(() =>
            _manager.SubmitCard(
                North,
                new CardPlayRequest(card.Suit, card.Rank)));

        var after = _manager.SyncRoom(North);

        Assert.Multiple(() =>
        {
            Assert.That(after.Version, Is.EqualTo(before.Version));

            Assert.That(
                after.Game!.CurrentPlayerSeat,
                Is.EqualTo(before.Game.CurrentPlayerSeat));

            Assert.That(
                after.Game.YourHand,
                Is.EquivalentTo(before.Game.YourHand));

            Assert.That(after.CurrentTrick, Is.Null);
            Assert.That(after.CompletedTricks, Is.Empty);
        });
    }

    [Test]
    public void ReconnectedPlayerCanContinueAnActiveTrick()
    {
        AcceptContract();

        // West plays the first card.
        var west = _manager.SyncRoom(West);

        var westCard = west.LegalActions!
            .PlayableCards.First();

        _manager.SubmitCard(
            West,
            new CardPlayRequest(
                westCard.Suit,
                westCard.Rank));

        // South should act next, but loses their connection.
        var token = _manager.GetReconnectToken(South);
        var oldHand = _manager.GetMyGame(South).YourHand.ToArray();

        _manager.Disconnect(South);

        const string newSouthConnection = "conn-south-reconnected";

        _manager.Reconnect(
            newSouthConnection,
            west.Room.Code,
            token);

        _connections["South"] = newSouthConnection;

        var restored = _manager.SyncRoom(newSouthConnection);

        Assert.Multiple(() =>
        {
            Assert.That(restored.YourSeat, Is.EqualTo("South"));
            Assert.That(restored.Game!.YourHand,
                Is.EquivalentTo(oldHand));
            Assert.That(restored.CurrentTrick!.Plays,
                Has.Count.EqualTo(1));
            Assert.That(restored.Game.CurrentPlayerSeat,
                Is.EqualTo("South"));
        });

        var legalCard = restored.LegalActions!
            .PlayableCards.First();

        var result = _manager.SubmitCard(
            newSouthConnection,
            new CardPlayRequest(
                legalCard.Suit,
                legalCard.Rank));

        Assert.That(result.PublicState.CurrentTrick, Is.Not.Null);
        Assert.That(
            result.PublicState.CurrentTrick!.Plays,
            Has.Count.EqualTo(2));

        // Old connection can no longer act.
        Assert.Throws<InvalidOperationException>(() =>
            _manager.GetMyGame(South));

        // Continue all remaining cards after the reconnection.
        var final = FinishRemainingDeal();

        Assert.That(final.PublicState.DealCompleted, Is.True);
    }

    [Test]
    public void NextDealPreservesScoresAndClearsTrickHistory()
    {
        AcceptContract();
        FinishDeal();

        var beforeScore = _manager.GetMatchScore(North);
        var beforeVersion = _manager.SyncRoom(North).Version;

        var next = _manager.StartNextDealAfterCut(North);

        var after = _manager.SyncRoom(North);
        var afterScore = _manager.GetMatchScore(North);

        Assert.Multiple(() =>
        {
            Assert.That(next.PublicState.Phase,
                Is.EqualTo("Bidding"));

            Assert.That(next.PublicState.DealerSeat,
                Is.EqualTo("West"));

            Assert.That(next.PublicState.CurrentPlayerSeat,
                Is.EqualTo("South"));

            Assert.That(after.Version,
                Is.EqualTo(beforeVersion + 2));

            Assert.That(after.CompletedTricks, Is.Empty);
            Assert.That(after.CurrentTrick, Is.Null);
            Assert.That(after.Announcements, Is.Empty);

            Assert.That(afterScore.NorthSouthScore,
                Is.EqualTo(beforeScore.NorthSouthScore));

            Assert.That(afterScore.WestEastScore,
                Is.EqualTo(beforeScore.WestEastScore));

            Assert.That(afterScore.PendingHangingPoints,
                Is.EqualTo(beforeScore.PendingHangingPoints));
        });

        foreach (var snapshot in next.PrivateSnapshots.Values)
        {
            Assert.That(snapshot.YourHand, Has.Count.EqualTo(5));
        }
    }

    [Test]
    public void TwoConsecutiveDealsCanBeCompleted()
    {
        AcceptContract();
        FinishDeal();

        _manager.StartNextDealAfterCut(North);

        // The helper reads the current turn, so it also works
        // after the dealer changes.
        AcceptContract();

        var result = FinishDeal();

        Assert.Multiple(() =>
        {
            Assert.That(result.PublicState.DealCompleted, Is.True);
            Assert.That(result.PublicState.CompletedTrickCount,
                Is.EqualTo(8));
            Assert.That(result.PublicState.DealScore, Is.Not.Null);
        });
    }

    // ----------------------------------------------------
    // HELPERS
    // ----------------------------------------------------

    private void AcceptContract()
    {
        var current = _manager.SyncRoom(North);

        Assert.That(current.Game!.Phase, Is.EqualTo("Bidding"));

        var startingSeat = current.Game.CurrentPlayerSeat;
        var index = Array.IndexOf(Seats, startingSeat);

        Assert.That(index, Is.GreaterThanOrEqualTo(0));

        // The first bidder declares Hearts.
        var bidderConnection = _connections[startingSeat];

        _manager.SubmitBid(
            bidderConnection,
            new BidRequest("Bid", "Hearts"));

        // Three other players pass in turn order.
        for (int i = 1; i <= 3; i++)
        {
            var seat = Seats[(index + i) % Seats.Length];

            _manager.SubmitBid(
                _connections[seat],
                new BidRequest("Pass"));
        }

        var updated = _manager.SyncRoom(North);

        Assert.That(updated.Game!.Phase, Is.EqualTo("Playing"));

        foreach (var connection in _connections.Values)
        {
            Assert.That(
                _manager.GetMyGame(connection).YourHand,
                Has.Count.EqualTo(8));
        }
    }

    private CardPlaySubmissionResult FinishDeal()
    {
        return PlayCardsUntilScoring(32);
    }

    private CardPlaySubmissionResult FinishRemainingDeal()
    {
        var sync = _manager.SyncRoom(North);

        var cardsAlreadyPlayed =
            sync.CompletedTricks.Sum(t => t.Plays.Count) +
            (sync.CurrentTrick?.Plays.Count ?? 0);

        return PlayCardsUntilScoring(32 - cardsAlreadyPlayed);
    }

    private CardPlaySubmissionResult PlayCardsUntilScoring(
        int remainingCardCount)
    {
        CardPlaySubmissionResult? last = null;

        for (int i = 0; i < remainingCardCount; i++)
        {
            // Always read the authoritative turn.
            var current = _manager.SyncRoom(North);

            Assert.That(current.Game!.Phase,
                Is.EqualTo("Playing"));

            var seat = current.Game.CurrentPlayerSeat;
            var connection = _connections[seat];

            var playerSync = _manager.SyncRoom(connection);

            var legalCards = playerSync.LegalActions!.PlayableCards;

            Assert.That(
                legalCards,
                Is.Not.Empty,
                $"No legal cards for {seat} on move {i + 1}.");

            // Use the engine's legal actions instead of trying
            // random cards and catching exceptions.
            var card = legalCards[0];

            var oldVersion = playerSync.Version;

            last = _manager.SubmitCard(
                connection,
                new CardPlayRequest(card.Suit, card.Rank));

            var after = _manager.SyncRoom(connection);

            Assert.That(after.Version,
                Is.EqualTo(oldVersion + 1));
        }

        Assert.That(last, Is.Not.Null);
        Assert.That(last!.PublicState.DealCompleted, Is.True);

        return last;
    }
}
