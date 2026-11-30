using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using NUnit.Framework;

namespace BelotRuse.Tests.Rooms;

[TestFixture]
public sealed class GameStartTests
{
    private RoomManager _manager = null!;

    private string _roomCode = null!;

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
            options);

        var room = _manager.CreateRoom("conn-1", "North");
        _roomCode = room.Code;

        _manager.JoinRoom("conn-2", _roomCode, "West");
        _manager.JoinRoom("conn-3", _roomCode, "South");
        _manager.JoinRoom("conn-4", _roomCode, "East");
    }

    [Test]
    public void HostCanStartFullRoom()
    {
        var snapshots = _manager.StartGameAfterCut("conn-1");

        Assert.That(snapshots, Has.Count.EqualTo(4));

        foreach (var snapshot in snapshots.Values)
        {
            Assert.Multiple(() =>
            {
                Assert.That(snapshot.Phase, Is.EqualTo("Bidding"));
                Assert.That(snapshot.Players, Has.Count.EqualTo(4));
                Assert.That(snapshot.YourHand, Has.Count.EqualTo(5));
                Assert.That(snapshot.CurrentPlayerSeat, Is.EqualTo("West"));
            });
        }
    }

    [Test]
    public void EachPlayerReceivesDifferentHand()
    {
        var snapshots = _manager.StartGameAfterCut("conn-1");

        var hands = snapshots.Values
            .SelectMany(snapshot => snapshot.YourHand)
            .ToArray();

        // 4 players * 5 cards = 20 dealt cards.
        Assert.That(hands, Has.Length.EqualTo(20));

        // A 32-card deck cannot give the same card to two players.
        Assert.That(hands.Distinct(), Has.Exactly(20).Items);
    }

    [Test]
    public void PrivateSnapshotContainsOnlyViewerHand()
    {
        _manager.StartGameAfterCut("conn-1");

        var snapshot = _manager.GetMyGame("conn-2");

        Assert.That(snapshot.YourSeat, Is.EqualTo("West"));
        Assert.That(snapshot.YourHand, Has.Count.EqualTo(5));

        // Other players' public information contains only card counts.
        Assert.That(
            snapshot.Players.All(player => player.CardCount == 5),
            Is.True);
    }

    [Test]
    public void NonHostCannotStartGame()
    {
        Assert.Throws<InvalidOperationException>(() =>
            _manager.StartGameAfterCut("conn-2"));
    }

    [Test]
    public void GameCannotBeStartedTwice()
    {
        _manager.StartGameAfterCut("conn-1");

        Assert.Throws<InvalidOperationException>(() =>
            _manager.StartGameAfterCut("conn-1"));
    }

    [Test]
    public void FifthPlayerCannotJoinStartedGame()
    {
        _manager.StartGameAfterCut("conn-1");

        Assert.Throws<InvalidOperationException>(() =>
            _manager.JoinRoom(
                "conn-5",
                _roomCode,
                "FifthPlayer"));
    }

    [Test]
    public void ActiveGameContinuesWithABotWhenPlayerLeaves()
    {
        _manager.StartGameAfterCut("conn-1");
        var seat = _manager.GetMyGame("conn-2").YourSeat;

        var result = _manager.LeaveRoom("conn-2");

        Assert.That(result, Is.Not.Null);
        Assert.That(result!.Value.Snapshot!.Players.Single(player => player.Seat == seat).IsBot, Is.True);
        Assert.That(_manager.GetMyGame("conn-1").Phase, Is.EqualTo("Bidding"));
    }
}