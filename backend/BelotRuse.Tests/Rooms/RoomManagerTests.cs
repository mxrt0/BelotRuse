using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using NUnit.Framework;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class RoomManagerTests
{
    private RoomManager _manager = null!;

    [SetUp]
    public void SetUp()
    {
        var dealService = new DealService();
        var biddingService = new BiddingService(dealService);
        var announcementService = new AnnouncementService();
        var trickService = new TrickService(
            new PlayRules(),
            announcementService);

        var options = new RuseScoringOptions();
        var scoringRules = new RuseScoringRules(options);

        var scoringService = new ScoringService(
            scoringRules,
            announcementService);

        _manager = new RoomManager(
            dealService,
            biddingService,
            trickService,
            scoringService,
            announcementService,
            new DropCardsService(),
            options, lifecycleOptions: new RoomLifecycleOptions { MaxRooms = 2 });
    }

    [Test]
    public void CreatingRoomAddsHost()
    {
        var room = _manager.CreateRoom("connection-1", "Martin");

        Assert.Multiple(() =>
        {
            Assert.That(room.Code, Has.Length.EqualTo(6));
            Assert.That(room.Players, Has.Count.EqualTo(1));
            Assert.That(room.Players[0].IsHost, Is.True);
            Assert.That(room.Players[0].Seat, Is.EqualTo("North"));
            Assert.That(room.CanStart, Is.False);
        });
    }

    [Test]
    public void FourPlayersFillRoom()
    {
        var room = _manager.CreateRoom("conn-1", "Player1");

        _manager.JoinRoom("conn-2", room.Code, "Player2");
        _manager.JoinRoom("conn-3", room.Code, "Player3");

        var fullRoom = _manager.JoinRoom(
            "conn-4",
            room.Code,
            "Player4");

        Assert.That(fullRoom.Players, Has.Count.EqualTo(4));
        Assert.That(fullRoom.CanStart, Is.True);

        Assert.That(
            fullRoom.Players.Select(player => player.Seat).Distinct(),
            Has.Exactly(4).Items);
    }

    [Test]
    public void FifthPlayerCannotJoin()
    {
        var room = _manager.CreateRoom("conn-1", "Player1");

        _manager.JoinRoom("conn-2", room.Code, "Player2");
        _manager.JoinRoom("conn-3", room.Code, "Player3");
        _manager.JoinRoom("conn-4", room.Code, "Player4");

        Assert.Throws<InvalidOperationException>(() =>
            _manager.JoinRoom(
                "conn-5",
                room.Code,
                "Player5"));
    }

    [Test]
    public void OneConnectionCannotJoinTwoRooms()
    {
        _manager.CreateRoom("conn-1", "Player1");

        var secondRoom = _manager.CreateRoom(
            "conn-2",
            "Player2");

        Assert.Throws<InvalidOperationException>(() =>
            _manager.JoinRoom(
                "conn-1",
                secondRoom.Code,
                "Player1"));
    }

    [Test]
    public void HostPrivilegesTransferWhenHostLeaves()
    {
        var room = _manager.CreateRoom("conn-1", "Host");

        _manager.JoinRoom("conn-2", room.Code, "Friend");

        var result = _manager.LeaveRoom("conn-1");

        Assert.That(result, Is.Not.Null);
        Assert.That(result!.Value.Snapshot, Is.Not.Null);

        var updatedRoom = result.Value.Snapshot!;

        Assert.That(updatedRoom.Players, Has.Count.EqualTo(1));
        Assert.That(updatedRoom.Players[0].IsHost, Is.True);
        Assert.That(updatedRoom.Players[0].DisplayName, Is.EqualTo("Friend"));
    }

    [Test]
    public void CapacityRejectsNewRoomsButAllowsJoiningAndReusesFreedCapacity()
    {
        var first = _manager.CreateRoom("first-host", "Host");
        _manager.CreateRoom("second-host", "Host");
        Assert.Throws<InvalidOperationException>(() => _manager.CreateRoom("third-host", "Host"));
        Assert.That(_manager.JoinRoom("guest", first.Code, "Guest").Players, Has.Count.EqualTo(2));
        _manager.LeaveRoom("second-host");
        Assert.That(_manager.CreateRoom("third-host", "Host").Players, Has.Count.EqualTo(1));
    }

    [Test]
    public void EmptyRoomsAreDeleted()
    {
        var room = _manager.CreateRoom("conn-1", "Host");

        _manager.LeaveRoom("conn-1");

        Assert.Throws<InvalidOperationException>(() =>
            _manager.GetSnapshot(room.Code));
    }
}
