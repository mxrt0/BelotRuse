using BelotRuse.Api.Poker;
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using NUnit.Framework;

namespace BelotRuse.Tests.Rooms;

public sealed class SpectatorTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private static RoomManager Belote(Clock clock)
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        return new RoomManager(deals, new BiddingService(deals), new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements), announcements, new DropCardsService(),
            new RuseScoringOptions(), clock);
    }

    [Test]
    public void BeloteSpectatorsFollowTheWholeGameWithoutEverSeeingAHand()
    {
        var clock = new Clock();
        var rooms = Belote(clock);
        var code = rooms.CreateRoom("host", "Host").Code;
        rooms.FillWithBots("host");

        var lobby = rooms.Spectate("watcher", code.ToLowerInvariant());
        Assert.That(lobby.IsSpectator, Is.True);
        Assert.That(lobby.Room.SpectatorCount, Is.EqualTo(1));
        Assert.That(lobby.Room.Players.Select(player => player.DisplayName), Does.Not.Contain(""));

        rooms.StartGame("host");
        var phases = new HashSet<string>();
        for (var step = 0; step < 400; step++)
        {
            var seen = rooms.SyncRoom("watcher");
            phases.Add(seen.Game!.Phase);
            Assert.That(seen.IsSpectator, Is.True);
            Assert.That(seen.Game.YourHand, Is.Empty);
            Assert.That(seen.LegalActions, Is.Null);
            Assert.That(seen.Version, Is.EqualTo(rooms.SyncRoom("host").Version));
            clock.Now = clock.Now.AddSeconds(31);
            rooms.ProcessExpiredActions();
        }
        Assert.That(phases, Is.SupersetOf(new[] { "Cutting", "Bidding", "Playing" }));
        Assert.That(rooms.SyncRoom("host").IsSpectator, Is.False);
    }

    [Test]
    public void BeloteSpectatorsCannotActAndCanLaterTakeASeat()
    {
        var rooms = Belote(new Clock());
        var code = rooms.CreateRoom("host", "Host").Code;
        rooms.Spectate("watcher", code);

        Assert.Multiple(() =>
        {
            Assert.Throws<InvalidOperationException>(() => rooms.SendReaction("watcher", "Smile"));
            Assert.Throws<InvalidOperationException>(() => rooms.StartGame("watcher"));
            Assert.Throws<InvalidOperationException>(() => rooms.FillWithBots("watcher"));
            Assert.Throws<InvalidOperationException>(() => rooms.SubmitBid("watcher", new BidRequest("Pass")));
            Assert.Throws<InvalidOperationException>(() => rooms.CutDeck("watcher", 5));
        });

        rooms.JoinRoom("watcher", code, "Late");
        var room = rooms.GetSnapshot(code);
        Assert.That(room.SpectatorCount, Is.Zero);
        Assert.That(room.Players.Select(player => player.DisplayName), Does.Contain("Late"));
    }

    [Test]
    public void BeloteRoomsCapSpectatorsAndForgetThemWhenTheyLeave()
    {
        var rooms = Belote(new Clock());
        var code = rooms.CreateRoom("host", "Host").Code;
        for (var index = 0; index < RoomManager.MaxSpectators; index++) rooms.Spectate($"watcher-{index}", code);
        Assert.Throws<InvalidOperationException>(() => rooms.Spectate("one-too-many", code));

        Assert.That(rooms.StopSpectating("watcher-0"), Is.EqualTo(code));
        Assert.That(rooms.StopSpectating("watcher-0"), Is.Null);
        Assert.That(rooms.GetSnapshot(code).SpectatorCount, Is.EqualTo(RoomManager.MaxSpectators - 1));

        rooms.LeaveRoom("host");
        Assert.Throws<InvalidOperationException>(() => rooms.SyncRoom("watcher-1"));
        Assert.Throws<InvalidOperationException>(() => rooms.Spectate("late", "NOPE00"));
    }

    [Test]
    public void PokerSpectatorsSeeNoHoleCardsUntilShowdownAndCannotAct()
    {
        var clock = new Clock();
        var rooms = new PokerRooms(clock, new Api.Rooms.RoomLifecycleOptions());
        var code = rooms.Create("host", "Host").Snapshot.Code;
        rooms.FillWithBots("host");
        rooms.Start("host");

        var seen = rooms.Spectate("watcher", code);
        Assert.Multiple(() =>
        {
            Assert.That(seen.IsSpectator, Is.True);
            Assert.That(seen.YourSeat, Is.EqualTo(-1));
            Assert.That(seen.SpectatorCount, Is.EqualTo(1));
            Assert.That(rooms.Views(code).Select(view => view.Connection), Does.Contain("watcher"));
            Assert.Throws<InvalidOperationException>(() => rooms.Act("watcher", "Fold", 0));
            Assert.Throws<InvalidOperationException>(() => rooms.ReturnToLobby("watcher"));
        });

        for (var step = 0; step < 300; step++)
        {
            var view = rooms.Sync("watcher");
            Assert.That(view.ToCall, Is.Zero);
            if (view.Phase is not ("Results" or "Complete"))
                Assert.That(view.Players.SelectMany(player => player.Cards), Is.Empty, $"Cards leaked in {view.Phase}.");
            clock.Now = clock.Now.AddSeconds(31);
            rooms.Tick();
        }

        Assert.That(rooms.StopSpectating("watcher"), Is.EqualTo(code));
        Assert.Throws<InvalidOperationException>(() => rooms.Sync("watcher"));
    }
}
