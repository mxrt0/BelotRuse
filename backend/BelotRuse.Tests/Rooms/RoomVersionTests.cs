
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using NUnit.Framework;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class RoomVersionTests
{
    private RoomManager _manager = null!;
    private string _roomCode = null!;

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

        var tricks = new TrickService(new PlayRules(), announcements);

        var scoring = new ScoringService(
            new RuseScoringRules(options),
            announcements);

        _manager = new RoomManager(
            deals,
            bidding,
            tricks,
            scoring,
            announcements,
            new DropCardsService(),
            options);

        var room = _manager.CreateRoom(North, "North");
        _roomCode = room.Code;

        _manager.JoinRoom(West, _roomCode, "West");
        _manager.JoinRoom(South, _roomCode, "South");
        _manager.JoinRoom(East, _roomCode, "East");
    }

    [Test]
    public void NewRoomStartsAtVersionOne()
    {
        var manager = CreateManager();

        var room = manager.CreateRoom("host", "Host");

        var change = manager.GetRoomChange(room.Code);

        Assert.That(change.Version, Is.EqualTo(1));
    }

    [Test]
    public void JoiningIncrementsVersion()
    {
        var manager = CreateManager();

        var room = manager.CreateRoom("host", "Host");

        var before = manager.GetRoomChange(room.Code).Version;

        manager.JoinRoom("friend", room.Code, "Friend");

        var after = manager.GetRoomChange(room.Code).Version;

        Assert.That(after, Is.EqualTo(before + 1));
    }

    [Test]
    public void StartingGameIncrementsVersion()
    {
        var before = GetVersion();

        _manager.StartGame(North);

        Assert.That(GetVersion(), Is.EqualTo(before + 1));
    }

    [Test]
    public void SuccessfulBidIncrementsVersion()
    {
        _manager.StartGameAfterCut(North);

        var before = GetVersion();

        _manager.SubmitBid(
            West,
            new BidRequest("Bid", "Hearts"));

        Assert.That(GetVersion(), Is.EqualTo(before + 1));
    }

    [Test]
    public void InvalidBidDoesNotIncrementVersion()
    {
        _manager.StartGameAfterCut(North);

        var before = GetVersion();

        Assert.Throws<ArgumentException>(() =>
            _manager.SubmitBid(
                West,
                new BidRequest("Bid", "InvalidContract")));

        Assert.That(GetVersion(), Is.EqualTo(before));
    }

    [Test]
    public void SuccessfulCardPlayIncrementsVersion()
    {
        StartHeartsDeal();

        var before = GetVersion();

        var hand = _manager.GetMyGame(West).YourHand;
        var card = hand[0];

        _manager.SubmitCard(
            West,
            new CardPlayRequest(card.Suit, card.Rank));

        Assert.That(GetVersion(), Is.EqualTo(before + 1));
    }

    [Test]
    public void InvalidCardPlayDoesNotIncrementVersion()
    {
        StartHeartsDeal();

        var before = GetVersion();

        // North is not allowed to play before West.
        var card = _manager.GetMyGame(North).YourHand[0];

        Assert.Throws<InvalidOperationException>(() =>
            _manager.SubmitCard(
                North,
                new CardPlayRequest(card.Suit, card.Rank)));

        Assert.That(GetVersion(), Is.EqualTo(before));
    }

    [Test]
    public void SyncSnapshotVersionMatchesLatestRoomVersion()
    {
        _manager.StartGameAfterCut(North);

        _manager.SubmitBid(
            West,
            new BidRequest("Bid", "Hearts"));

        var sync = _manager.SyncRoom(South);

        Assert.That(
            sync.Version,
            Is.EqualTo(GetVersion()));

        Assert.That(
            sync.Bidding!.HighestBid,
            Is.EqualTo("Hearts"));
    }

    [Test]
    public void DisconnectIncrementsVersion()
    {
        var before = GetVersion();

        _manager.Disconnect(West);

        Assert.That(GetVersion(), Is.EqualTo(before + 1));
    }

    [Test]
    public void StaleDisconnectDoesNotIncrementVersion()
    {
        var token = _manager.GetReconnectToken(West);

        _manager.Reconnect(
            "conn-west-new",
            _roomCode,
            token);

        var before = GetVersion();

        // This is the connection ID that has already been replaced.
        var result = _manager.Disconnect(West);

        Assert.That(result, Is.Null);
        Assert.That(GetVersion(), Is.EqualTo(before));
    }

    [Test]
    public void ReconnectIncrementsVersion()
    {
        var token = _manager.GetReconnectToken(West);

        _manager.Disconnect(West);

        var before = GetVersion();

        _manager.Reconnect(
            "conn-west-new",
            _roomCode,
            token);

        Assert.That(GetVersion(), Is.EqualTo(before + 1));
    }

    [Test]
    public void InvalidAnnouncementDoesNotIncrementVersion()
    {
        StartHeartsDeal();

        var before = GetVersion();

        Assert.Throws<ArgumentException>(() =>
            _manager.SubmitAnnouncement(
                West,
                new AnnouncementRequest(
                    Kind: "Invalid")));

        Assert.That(GetVersion(), Is.EqualTo(before));
    }

    [Test]
    public void DeletedRoomNoLongerHasVersion()
    {
        var manager = CreateManager();

        var room = manager.CreateRoom("host", "Host");

        manager.LeaveRoom("host");

        Assert.Throws<InvalidOperationException>(() =>
            manager.GetRoomChange(room.Code));
    }

    // Helpers

    private long GetVersion()
    {
        return _manager.GetRoomChange(_roomCode).Version;
    }

    private void StartHeartsDeal()
    {
        _manager.StartGameAfterCut(North);

        _manager.SubmitBid(
            West,
            new BidRequest("Bid", "Hearts"));

        _manager.SubmitBid(
            South,
            new BidRequest("Pass"));

        _manager.SubmitBid(
            East,
            new BidRequest("Pass"));

        _manager.SubmitBid(
            North,
            new BidRequest("Pass"));

        Assert.That(
            _manager.GetMyGame(West).Phase,
            Is.EqualTo("Playing"));
    }

    private static RoomManager CreateManager()
    {
        var deals = new DealService();
        var bidding = new BiddingService(deals);
        var announcements = new AnnouncementService();
        var options = new RuseScoringOptions();

        return new RoomManager(
            deals,
            bidding,
            new TrickService(new PlayRules(), announcements),
            new ScoringService(
                new RuseScoringRules(options),
                announcements),
            announcements,
            new DropCardsService(),
            options);
    }
}
