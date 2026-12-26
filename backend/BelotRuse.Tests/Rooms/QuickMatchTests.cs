using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using NUnit.Framework;

namespace BelotRuse.Tests.Rooms;

public sealed class QuickMatchTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private readonly Clock _clock = new();

    private RoomManager Rooms(int maxRooms = 50)
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        return new RoomManager(deals, new BiddingService(deals), new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements), announcements, new DropCardsService(),
            new RuseScoringOptions(), _clock, new ActionTimingOptions { QuickMatchSeconds = 20 },
            new RoomLifecycleOptions { MaxRooms = maxRooms });
    }

    [Test]
    public void FourPeopleAreSeatedTogetherAtOnceWithTheirOwnSeats()
    {
        var rooms = Rooms();
        foreach (var name in new[] { "a", "b", "c", "d" }) rooms.FindMatch(name, $"Player {name}");

        var match = rooms.ProcessQuickMatches().Single();
        Assert.Multiple(() =>
        {
            Assert.That(match.Sessions.Keys, Is.EquivalentTo(new[] { "a", "b", "c", "d" }));
            Assert.That(match.Sessions.Values.Select(session => session.ReconnectToken).Distinct().Count(), Is.EqualTo(4));
            Assert.That(match.Sessions["a"].Room.IsQuick, Is.True);
            Assert.That(match.Sessions["a"].Room.IsPublic, Is.False);
            Assert.That(match.Sessions["a"].Room.Players.Any(player => player.IsBot), Is.False);
            Assert.That(rooms.QueueStatus().Waiting, Is.Zero);
        });
        Assert.Throws<InvalidOperationException>(() => rooms.SetListing("a", true, null));
        var view = rooms.SyncRoom("c");
        Assert.Multiple(() =>
        {
            Assert.That(view.Game!.Phase, Is.EqualTo("Cutting"));
            Assert.That(view.Room.Code, Is.EqualTo(match.RoomCode));
        });
    }

    [Test]
    public void FewerPeopleWaitAndThenGetBots()
    {
        var rooms = Rooms();
        rooms.FindMatch("a", "Player A");
        _clock.Now = _clock.Now.AddSeconds(5);
        var status = rooms.FindMatch("b", "Player B");
        Assert.Multiple(() =>
        {
            Assert.That(status.Waiting, Is.EqualTo(2));
            Assert.That(status.BotsAtUtc, Is.EqualTo(_clock.Now.AddSeconds(15)));
        });

        _clock.Now = _clock.Now.AddSeconds(14);
        Assert.That(rooms.ProcessQuickMatches(), Is.Empty);

        _clock.Now = _clock.Now.AddSeconds(1);
        var match = rooms.ProcessQuickMatches().Single();
        var players = match.Sessions["a"].Room.Players;
        Assert.Multiple(() =>
        {
            Assert.That(match.Sessions.Keys, Is.EquivalentTo(new[] { "a", "b" }));
            Assert.That(players.Count(player => player.IsBot), Is.EqualTo(2));
            Assert.That(players.Select(player => player.Seat).Distinct().Count(), Is.EqualTo(4));
            Assert.That(rooms.SyncRoom("b").Game, Is.Not.Null);
        });
    }

    [Test]
    public void LeavingTheQueueOrTakingASeatStopsTheSearch()
    {
        var rooms = Rooms();
        rooms.FindMatch("a", "Player A");
        rooms.FindMatch("b", "Player B");
        Assert.Throws<InvalidOperationException>(() => rooms.FindMatch("a", "Player A"));

        Assert.That(rooms.CancelMatch("a"), Is.True);
        Assert.That(rooms.CancelMatch("a"), Is.False);
        rooms.CreateRoom("b", "Player B");
        Assert.That(rooms.QueueStatus().Waiting, Is.Zero);
        Assert.Throws<InvalidOperationException>(() => rooms.FindMatch("b", "Player B"));

        _clock.Now = _clock.Now.AddMinutes(5);
        Assert.That(rooms.ProcessQuickMatches(), Is.Empty);
    }

    [Test]
    public void TheRoomLimitHoldsPlayersInTheQueue()
    {
        var rooms = Rooms(maxRooms: 1);
        rooms.CreateRoom("host", "Host");
        rooms.FindMatch("a", "Player A");
        _clock.Now = _clock.Now.AddMinutes(1);
        Assert.Multiple(() =>
        {
            Assert.That(rooms.ProcessQuickMatches(), Is.Empty);
            Assert.That(rooms.QueueStatus().Waiting, Is.EqualTo(1));
        });
    }

    [Test]
    public void EightPeopleMakeTwoTablesInArrivalOrder()
    {
        var rooms = Rooms();
        for (var i = 0; i < 9; i++) rooms.FindMatch($"p{i}", $"Player {i}");
        var matches = rooms.ProcessQuickMatches();
        Assert.Multiple(() =>
        {
            Assert.That(matches, Has.Count.EqualTo(2));
            Assert.That(matches[0].Sessions.Keys, Is.EquivalentTo(new[] { "p0", "p1", "p2", "p3" }));
            Assert.That(rooms.QueuedConnections(), Is.EqualTo(new[] { "p8" }));
        });
    }

    [Test]
    public void NamesAreCheckedBeforeQueueing()
    {
        Assert.Throws<ArgumentException>(() => Rooms().FindMatch("a", "   "));
    }
}
