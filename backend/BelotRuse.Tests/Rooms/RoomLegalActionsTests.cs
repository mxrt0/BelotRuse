
using BelotRoom.Api.Rooms;
using BelotRoom.Game.Announcements;
using BelotRoom.Game.Rules;
using BelotRoom.Game.Scoring;
using BelotRoom.Game.Services;
using NUnit.Framework;

namespace BelotRoom.Game.Tests.Rooms;

[TestFixture]
public sealed class RoomLegalActionsTests
{
    private RoomManager _manager = null!;

    private const string North = "conn-1";
    private const string West = "conn-2";
    private const string South = "conn-3";
    private const string East = "conn-4";

    [SetUp]
    public void SetUp()
    {
        var deals = new DealService();
        var bidding = new BiddingService(deals);
        var announcements = new AnnouncementService();
        var options = new RuseScoringOptions();

        _manager = new RoomManager(
            deals,
            bidding,
            new TrickService(new PlayRules(), announcements),
            new ScoringService(
                new RuseScoringRules(options),
                announcements),
            announcements,
            options);

        var room = _manager.CreateRoom(North, "North");

        _manager.JoinRoom(West, room.Code, "West");
        _manager.JoinRoom(South, room.Code, "South");
        _manager.JoinRoom(East, room.Code, "East");

        _manager.StartGame(North);
    }

    private void AcceptContract()
    {
        _manager.SubmitBid(
            West, new BidRequest("Bid", "Hearts"));

        _manager.SubmitBid(
            South, new BidRequest("Pass"));

        _manager.SubmitBid(
            East, new BidRequest("Pass"));

        _manager.SubmitBid(
            North, new BidRequest("Pass"));
    }

    [Test]
    public void NoPlayableCardsDuringBidding()
    {
        var sync = _manager.SyncRoom(West);

        Assert.That(sync.LegalActions, Is.Not.Null);
        Assert.That(sync.LegalActions!.PlayableCards, Is.Empty);
        Assert.That(sync.LegalActions.CanAnnounce, Is.False);
    }

    [Test]
    public void OnlyCurrentPlayerReceivesLegalCards()
    {
        AcceptContract();

        var west = _manager.SyncRoom(West);
        var north = _manager.SyncRoom(North);

        Assert.Multiple(() =>
        {
            Assert.That(
                west.LegalActions!.PlayableCards,
                Has.Count.EqualTo(8));

            Assert.That(
                north.LegalActions!.PlayableCards,
                Is.Empty);

            Assert.That(
                west.LegalActions.CanAnnounce,
                Is.True);

            Assert.That(
                north.LegalActions.CanAnnounce,
                Is.False);
        });
    }

    [Test]
    public void EveryLegalCardBelongsToPlayersHand()
    {
        AcceptContract();

        var sync = _manager.SyncRoom(West);

        var hand = sync.Game!.YourHand.ToHashSet();

        foreach (var card in sync.LegalActions!.PlayableCards)
        {
            Assert.That(
                hand.Contains(card),
                Is.True);
        }
    }

    [Test]
    public void PlayingCardUpdatesLegalActionsForNextPlayer()
    {
        AcceptContract();

        var before = _manager.SyncRoom(West);

        var card = before.LegalActions!
            .PlayableCards.First();

        _manager.SubmitCard(
            West,
            new CardPlayRequest(card.Suit, card.Rank));

        var westAfter = _manager.SyncRoom(West);
        var southAfter = _manager.SyncRoom(South);

        Assert.Multiple(() =>
        {
            Assert.That(
                westAfter.LegalActions!.PlayableCards,
                Is.Empty);

            Assert.That(
                westAfter.LegalActions.CanAnnounce,
                Is.False);

            Assert.That(
                southAfter.Game!.CurrentPlayerSeat,
                Is.EqualTo("South"));

            Assert.That(
                southAfter.LegalActions!.PlayableCards,
                Is.Not.Empty);
        });
    }
}
