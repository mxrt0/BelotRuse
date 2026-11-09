
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using NUnit.Framework;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class RoomReconnectionTests
{
    private RoomManager _manager = null!;
    private string _roomCode = null!;
    private ReconnectionClock _clock = null!;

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
        _clock = new ReconnectionClock();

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
            options, _clock);

        var room = _manager.CreateRoom(North, "North");
        _roomCode = room.Code;

        _manager.JoinRoom(West, _roomCode, "West");
        _manager.JoinRoom(South, _roomCode, "South");
        _manager.JoinRoom(East, _roomCode, "East");

        _manager.StartGameAfterCut(North);
    }

    [Test]
    public void DisconnectPreservesPlayerSeat()
    {
        var before = _manager.GetMyGame(West);

        var room = _manager.Disconnect(West);

        Assert.That(room, Is.Not.Null);
        Assert.That(room!.Players, Has.Count.EqualTo(4));

        var west = room.Players.Single(
            p => p.Seat == "West");

        Assert.Multiple(() =>
        {
            Assert.That(west.DisplayName, Is.EqualTo("West"));
            Assert.That(west.IsConnected, Is.False);
        });

        // The old connection must no longer be authorized.
        Assert.Throws<InvalidOperationException>(() =>
            _manager.GetMyGame(West));
    }

    [Test]
    public void ReconnectRestoresSameSeatAndHand()
    {
        var before = _manager.GetMyGame(West);
        var token = _manager.GetReconnectToken(West);

        _manager.Disconnect(West);

        var (room, _) = _manager.Reconnect(
            "conn-west-new",
            _roomCode,
            token);

        var after = _manager.GetMyGame("conn-west-new");

        Assert.Multiple(() =>
        {
            Assert.That(after.YourSeat, Is.EqualTo("West"));

            Assert.That(
                after.YourHand,
                Is.EquivalentTo(before.YourHand));

            Assert.That(after.Phase, Is.EqualTo(before.Phase));

            Assert.That(room.Players.Single(
                p => p.Seat == "West").IsConnected,
                Is.True);
        });
    }

    [Test]
    public void ReconnectRejectsInvalidToken()
    {
        _manager.Disconnect(West);

        Assert.Throws<InvalidOperationException>(() =>
            _manager.Reconnect(
                "attacker",
                _roomCode,
                "invalid-token"));
    }

    [Test]
    public void ReconnectInvalidatesOldConnection()
    {
        var token = _manager.GetReconnectToken(West);

        // The old connection is still active, but replaced.
        var (_, previousConnectionId) = _manager.Reconnect(
            "conn-west-new",
            _roomCode,
            token);

        Assert.That(previousConnectionId, Is.EqualTo(West));

        Assert.Throws<InvalidOperationException>(() =>
            _manager.GetMyGame(West));

        Assert.That(
            _manager.GetMyGame("conn-west-new").YourSeat,
            Is.EqualTo("West"));
    }

    [Test]
    public void StaleDisconnectCannotRemoveReconnectedPlayer()
    {
        var token = _manager.GetReconnectToken(West);

        _manager.Reconnect(
            "conn-west-new",
            _roomCode,
            token);

        // Old connection finally disconnects.
        var staleResult = _manager.Disconnect(West);

        Assert.That(staleResult, Is.Null);

        // The new connection is unaffected.
        var current = _manager.GetMyGame("conn-west-new");

        Assert.That(current.YourSeat, Is.EqualTo("West"));
    }

    [Test]
    public void CannotReconnectConnectionAlreadyInRoom()
    {
        var token = _manager.GetReconnectToken(West);

        Assert.Throws<InvalidOperationException>(() =>
            _manager.Reconnect(
                North,
                _roomCode,
                token));
    }

    [Test]
    public void DisconnectedPlayerCannotBeReplacedByFifthPlayer()
    {
        _manager.Disconnect(West);

        Assert.Throws<InvalidOperationException>(() =>
            _manager.JoinRoom(
                "conn-5",
                _roomCode,
                "NewPlayer"));
    }

    [Test]
    public void SyncRoomContainsOnlyRequestingPlayersHand()
    {
        var sync = _manager.SyncRoom(West);

        Assert.That(sync.Game, Is.Not.Null);

        Assert.Multiple(() =>
        {
            Assert.That(sync.Room.Players, Has.Count.EqualTo(4));
            Assert.That(sync.Game!.YourSeat, Is.EqualTo("West"));
            Assert.That(sync.Game.YourHand, Has.Count.EqualTo(5));

            Assert.That(sync.Bidding, Is.Not.Null);
            Assert.That(sync.Bidding!.Phase, Is.EqualTo("Bidding"));

            Assert.That(sync.CurrentTrick, Is.Null);
            Assert.That(sync.CompletedTricks, Is.Empty);
            Assert.That(sync.MatchScore, Is.Not.Null);
        });

        // Public player data exposes counts, not card collections.
        Assert.That(
            sync.Game!.Players.All(p => p.CardCount == 5),
            Is.True);
    }

    [Test]
    public void SyncRoomWorksAfterReconnecting()
    {
        var token = _manager.GetReconnectToken(West);

        _manager.Disconnect(West);

        _manager.Reconnect(
            "conn-west-new",
            _roomCode,
            token);

        var sync = _manager.SyncRoom("conn-west-new");

        Assert.That(sync.Game, Is.Not.Null);
        Assert.That(sync.Game!.YourSeat, Is.EqualTo("West"));
        Assert.That(sync.Game.YourHand, Has.Count.EqualTo(5));
    }

    [Test]
    public void ReconnectedPlayerCanContinueBidding()
    {
        var token = _manager.GetReconnectToken(West);

        _manager.Disconnect(West);

        _manager.Reconnect(
            "conn-west-new",
            _roomCode,
            token);

        // West is the first bidder.
        var bid = _manager.SubmitBid(
            "conn-west-new",
            new BidRequest("Bid", "Hearts"));

        Assert.Multiple(() =>
        {
            Assert.That(
                bid.PublicState.HighestBid,
                Is.EqualTo("Hearts"));

            Assert.That(
                bid.PublicState.CurrentPlayerSeat,
                Is.EqualTo("South"));
        });
    }

    [Test]
    public void SyncRoomRestoresContractAndEightCards()
    {
        AcceptHeartsContract();

        var token = _manager.GetReconnectToken(West);

        _manager.Disconnect(West);

        _manager.Reconnect(
            "conn-west-new",
            _roomCode,
            token);

        var sync = _manager.SyncRoom("conn-west-new");

        Assert.Multiple(() =>
        {
            Assert.That(sync.Game!.Phase, Is.EqualTo("Playing"));
            Assert.That(sync.Game.YourHand, Has.Count.EqualTo(8));

            Assert.That(sync.Bidding!.Contract, Is.EqualTo("Hearts"));
            Assert.That(
                sync.Bidding.ContractOwnerSeat,
                Is.EqualTo("West"));
        });
    }

    [Test]
    public void SyncRoomRestoresCurrentTrick()
    {
        AcceptHeartsContract();

        var west = _manager.GetMyGame(West);
        var card = west.YourHand[0];

        _manager.SubmitCard(
            West,
            new CardPlayRequest(card.Suit, card.Rank));

        var sync = _manager.SyncRoom(South);

        Assert.That(sync.CurrentTrick, Is.Not.Null);
        Assert.That(sync.CurrentTrick!.Plays, Has.Count.EqualTo(1));

        Assert.That(
            sync.CurrentTrick.Plays[0].Seat,
            Is.EqualTo("West"));

        Assert.That(
            sync.Game!.CurrentPlayerSeat,
            Is.EqualTo("South"));
    }

    [Test]
    public void ReconnectRestoresLastBidsAndDoesNotResetTheDeadline()
    {
        AcceptHeartsContract();
        var before = _manager.SyncRoom(West);
        var token = _manager.GetReconnectToken(West);
        _manager.Disconnect(West);
        _clock.Advance(TimeSpan.FromSeconds(5));
        _manager.Reconnect("west-restored", _roomCode, token);
        var after = _manager.SyncRoom("west-restored");
        Assert.That(after.Bidding!.LastActions["West"].Contract, Is.EqualTo("Hearts"));
        Assert.That(after.Bidding.LastActions["North"].Kind, Is.EqualTo("Pass"));
        Assert.That(after.Game!.ActionDeadlineUtc, Is.EqualTo(before.Game!.ActionDeadlineUtc));
        Assert.That(after.YourSeat, Is.EqualTo(before.YourSeat));
        Assert.That(after.Game.YourHand, Is.EquivalentTo(before.Game.YourHand));
    }

    [Test]
    public void FullyDisconnectedRoomsExpireAfterTheReconnectWindow()
    {
        foreach (var connection in new[] { North, West, South, East }) _manager.Disconnect(connection);
        _clock.Advance(TimeSpan.FromMinutes(29));
        _manager.ProcessExpiredActions();
        Assert.That(_manager.GetSnapshot(_roomCode).Players, Has.Count.EqualTo(4));
        _clock.Advance(TimeSpan.FromMinutes(1));
        _manager.ProcessExpiredActions();
        Assert.Throws<InvalidOperationException>(() => _manager.GetSnapshot(_roomCode));
    }

    [Test]
    public void ReconnectingCancelsAbandonedRoomExpiry()
    {
        var token = _manager.GetReconnectToken(West);
        foreach (var connection in new[] { North, West, South, East }) _manager.Disconnect(connection);
        _clock.Advance(TimeSpan.FromMinutes(29));
        _manager.Reconnect("west-restored", _roomCode, token);
        _clock.Advance(TimeSpan.FromMinutes(2));
        _manager.ProcessExpiredActions();
        Assert.That(_manager.SyncRoom("west-restored").YourSeat, Is.EqualTo("West"));
    }

    [Test]
    public void JoiningAnAbandonedLobbyCancelsItsExpiry()
    {
        var lobby = _manager.CreateRoom("lobby-host", "Host");
        _manager.Disconnect("lobby-host");
        _clock.Advance(TimeSpan.FromMinutes(29));
        _manager.JoinRoom("new-guest", lobby.Code, "Guest");
        _clock.Advance(TimeSpan.FromMinutes(2));
        _manager.ProcessExpiredActions();
        Assert.That(_manager.SyncRoom("new-guest").Room.Players, Has.Count.EqualTo(2));
    }

    private sealed class ReconnectionClock : TimeProvider
    {
        private DateTimeOffset _now = DateTimeOffset.UnixEpoch;
        public override DateTimeOffset GetUtcNow() => _now;
        public void Advance(TimeSpan elapsed) => _now += elapsed;
    }

    private void AcceptHeartsContract()
    {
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
    }
}
