using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class RoomTeamSelectionTests
{
    private RoomManager _rooms = null!;
    private string _code = null!;

    [SetUp]
    public void SetUp()
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        var options = new RuseScoringOptions();
        _rooms = new RoomManager(deals, new BiddingService(deals),
            new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(options), announcements),
            announcements, new DropCardsService(), options);
        _code = _rooms.CreateRoom("host", "Host").Code;
    }

    private void FillRoom()
    {
        _rooms.JoinRoom("second", _code, "Second");
        _rooms.JoinRoom("third", _code, "Third");
        _rooms.JoinRoom("fourth", _code, "Fourth");
    }

    [Test]
    public void MovingToEmptySeatUpdatesPrivateSeatAndNextJoinUsesVacancy()
    {
        var before = _rooms.SyncRoom("host");
        var room = _rooms.ChooseSeat("host", "West");
        Assert.That(room.Players.Single().Seat, Is.EqualTo("West"));
        Assert.That(_rooms.SyncRoom("host").YourSeat, Is.EqualTo("West"));
        Assert.That(_rooms.SyncRoom("host").Version, Is.EqualTo(before.Version + 1));
        var joined = _rooms.JoinRoom("second", _code, "Second");
        Assert.That(joined.Players.Single(p => p.DisplayName == "Second").Seat, Is.EqualTo("North"));
        Assert.That(joined.CanStart, Is.False);
    }

    [Test]
    public void FullRoomCanSwapPartnersWithoutChangingPlayerIdentities()
    {
        FillRoom();
        var hostToken = _rooms.GetReconnectToken("host");
        var secondToken = _rooms.GetReconnectToken("second");
        var before = _rooms.SyncRoom("host").Version;
        var room = _rooms.ChooseSeat("second", "South");
        Assert.Multiple(() =>
        {
            Assert.That(_rooms.SyncRoom("second").YourSeat, Is.EqualTo("South"));
            Assert.That(_rooms.SyncRoom("third").YourSeat, Is.EqualTo("West"));
            Assert.That(_rooms.SyncRoom("host").YourSeat, Is.EqualTo("North"));
            Assert.That(room.Players.Single(p => p.IsHost).DisplayName, Is.EqualTo("Host"));
            Assert.That(room.Players.Select(p => p.Seat).Distinct().Count(), Is.EqualTo(4));
            Assert.That(room.CanStart, Is.True);
            Assert.That(_rooms.SyncRoom("host").Version, Is.EqualTo(before + 1));
            Assert.That(_rooms.GetReconnectToken("host"), Is.EqualTo(hostToken));
            Assert.That(_rooms.GetReconnectToken("second"), Is.EqualTo(secondToken));
        });
        _rooms.StartGame("host");
        Assert.That(_rooms.SyncRoom("second").Game!.YourSeat, Is.EqualTo("South"));
        Assert.That(_rooms.SyncRoom("third").Game!.YourSeat, Is.EqualTo("West"));
    }

    [Test]
    public void MovingHostPreservesStartPermissionAndDealerSeat()
    {
        FillRoom();
        _rooms.ChooseSeat("host", "East");
        Assert.Throws<InvalidOperationException>(() => _rooms.StartGame("fourth"));
        _rooms.StartGame("host");
        Assert.That(_rooms.SyncRoom("host").Game!.DealerSeat, Is.EqualTo("East"));
        Assert.That(_rooms.SyncRoom("fourth").YourSeat, Is.EqualTo("North"));
    }

    [Test]
    public void ChoosingCurrentSeatIsANoOp()
    {
        var before = _rooms.SyncRoom("host");
        _rooms.ChooseSeat("host", "North");
        Assert.That(_rooms.SyncRoom("host").Version, Is.EqualTo(before.Version));
    }

    [TestCase("")]
    [TestCase("0")]
    [TestCase("-1")]
    [TestCase("4")]
    [TestCase("north")]
    [TestCase("Other")]
    public void InvalidSeatCannotChangeLobby(string seat)
    {
        var before = _rooms.SyncRoom("host");
        Assert.Throws<ArgumentException>(() => _rooms.ChooseSeat("host", seat));
        Assert.That(_rooms.SyncRoom("host").Version, Is.EqualTo(before.Version));
        Assert.That(_rooms.SyncRoom("host").YourSeat, Is.EqualTo("North"));
    }

    [Test]
    public void OutsiderCannotChangeAnySeat()
    {
        var before = _rooms.SyncRoom("host").Version;
        Assert.Throws<InvalidOperationException>(() => _rooms.ChooseSeat("outsider", "South"));
        Assert.That(_rooms.SyncRoom("host").Version, Is.EqualTo(before));
    }

    [Test]
    public void SeatsLockWhenGameStarts()
    {
        FillRoom();
        _rooms.StartGame("host");
        var before = _rooms.SyncRoom("host");
        Assert.Throws<InvalidOperationException>(() => _rooms.ChooseSeat("host", "West"));
        Assert.That(_rooms.SyncRoom("host").Version, Is.EqualTo(before.Version));
        Assert.That(_rooms.SyncRoom("host").YourSeat, Is.EqualTo(before.YourSeat));
    }

    [Test]
    public void ReconnectionKeepsTheChosenSeatAndDisconnectedPlayersBlockStart()
    {
        FillRoom();
        var token = _rooms.GetReconnectToken("second");
        _rooms.Disconnect("second");
        var room = _rooms.ChooseSeat("host", "West");
        Assert.That(room.CanStart, Is.False);
        Assert.Throws<InvalidOperationException>(() => _rooms.StartGame("host"));
        _rooms.Reconnect("second-new", _code, token);
        Assert.That(_rooms.SyncRoom("second-new").YourSeat, Is.EqualTo("North"));
        Assert.That(_rooms.SyncRoom("host").YourSeat, Is.EqualTo("West"));
        _rooms.StartGame("host");
        Assert.That(_rooms.SyncRoom("second-new").Game!.YourSeat, Is.EqualTo("North"));
    }

    [Test]
    public void ConcurrentSwapsPreserveFourDistinctSeats()
    {
        FillRoom();
        Parallel.Invoke(() => _rooms.ChooseSeat("host", "West"),
            () => _rooms.ChooseSeat("third", "West"),
            () => _rooms.ChooseSeat("fourth", "West"));
        var room = _rooms.SyncRoom("host").Room;
        Assert.That(room.Players.Select(p => p.Seat).Distinct().Count(), Is.EqualTo(4));
        Assert.That(room.Players.Count(p => p.IsHost), Is.EqualTo(1));
        Assert.That(room.CanStart, Is.True);
    }
}
