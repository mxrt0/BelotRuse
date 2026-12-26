using BelotRuse.Api.Accounts;
using BelotRuse.Api.Cups;
using BelotRuse.Api.Poker;
using BelotRuse.Api.Rooms;
using BelotRuse.Api.Santase;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;

namespace BelotRuse.Tests.Rooms;

/// <summary>Playing again with the same people, in all three games: it starts once everyone who is still here agrees.</summary>
[TestFixture]
public sealed class RematchTests
{
    private sealed class Clock : TimeProvider
    {
        // Sunday 6 January 2030, 20:30 in Sofia: the Belote cup is open.
        public DateTimeOffset Now = new(2030, 1, 6, 18, 30, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class Recorder : IMatchRecorder
    {
        public List<MatchRecord> Matches { get; } = [];
        public void Record(MatchRecord match) => Matches.Add(match);
    }

    private Clock _clock = null!;
    private Recorder _recorder = null!;

    [SetUp]
    public void SetUp() => (_clock, _recorder) = (new Clock(), new Recorder());

    // ---- Belote ----

    private RoomManager Belote()
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        return new RoomManager(deals, new BiddingService(deals), new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements), announcements, new DropCardsService(),
            new RuseScoringOptions(), _clock, new ActionTimingOptions { QuickMatchSeconds = 20 },
            new RoomLifecycleOptions { AbandonedMinutes = 1_000_000 }, _recorder);
    }

    // Two people and two bots play to the end: the timer passes for the people, so the bots bid.
    private void PlayOut(RoomManager rooms, string viewer)
    {
        for (var step = 0; step < 50_000 && rooms.SyncRoom(viewer).MatchScore?.MatchWinner is null; step++)
        {
            _clock.Now = _clock.Now.AddSeconds(31);
            rooms.ProcessExpiredActions();
        }
        _clock.Now = _clock.Now.AddSeconds(31);
        rooms.ProcessExpiredActions();
        Assert.That(rooms.SyncRoom(viewer).MatchScore!.MatchWinner, Is.Not.Null);
    }

    private (RoomManager Rooms, string Code) FinishedBelote()
    {
        var rooms = Belote();
        var code = rooms.CreateRoom("a", "Player A").Code;
        rooms.JoinRoom("b", code, "Player B");
        rooms.SetRuleSet("a", "classic");
        rooms.FillWithBots("a");
        rooms.StartGame("a");
        Assert.Throws<InvalidOperationException>(() => rooms.Rematch("a"), "the match is still going");
        Assert.That(rooms.SyncRoom("a").Rematch, Is.Null);
        PlayOut(rooms, "a");
        return (rooms, code);
    }

    [Test]
    public void BeloteStartsAgainOnceEveryoneAgrees()
    {
        var (rooms, code) = FinishedBelote();
        var before = rooms.SyncRoom("a");
        Assert.That(before.Rematch, Has.Property("Agreed").Empty.And.Property("Needed").EqualTo(2));

        rooms.Rematch("b");
        rooms.Rematch("b");
        var waiting = rooms.SyncRoom("a");
        Assert.Multiple(() =>
        {
            Assert.That(waiting.Version, Is.GreaterThan(before.Version));
            Assert.That(waiting.Rematch!.Agreed, Has.Count.EqualTo(1), "agreeing twice is one vote");
            Assert.That(waiting.MatchScore!.MatchWinner, Is.Not.Null);
        });

        rooms.Rematch("a");
        var again = rooms.SyncRoom("a");
        Assert.Multiple(() =>
        {
            Assert.That(again.Game!.Phase, Is.EqualTo("Cutting"));
            Assert.That(again.Rematch, Is.Null);
            Assert.That(again.MatchScore, Has.Property("NorthSouthScore").EqualTo(0).And.Property("WestEastScore").EqualTo(0));
            Assert.That(again.MatchScore!.MatchWinner, Is.Null);
            Assert.That(again.DealHistory, Is.Empty);
            Assert.That(again.Room.RuleSet, Is.EqualTo("classic"));
            Assert.That(again.Room.Players.Select(player => (player.Seat, player.DisplayName)),
                Is.EqualTo(before.Room.Players.Select(player => (player.Seat, player.DisplayName))));
        });
        PlayOut(rooms, "a");
        Assert.That(rooms.SyncRoom("a").Rematch!.Agreed, Is.Empty, "the next one is asked again");
    }

    [Test]
    public void WhoeverLeavesNoLongerCountsAndABotTakesTheSeat()
    {
        var (rooms, _) = FinishedBelote();
        rooms.Rematch("a");
        rooms.LeaveRoom("b");
        rooms.ProcessExpiredActions();
        var again = rooms.SyncRoom("a");
        Assert.That(again.Game!.Phase, Is.EqualTo("Cutting"));
        Assert.That(again.Room.Players.Count(player => player.IsBot), Is.EqualTo(3));
    }

    [Test]
    public void ALostConnectionHoldsBeloteUpForHalfAMinute()
    {
        var (rooms, _) = FinishedBelote();
        rooms.Disconnect("a");
        rooms.Rematch("b");
        _clock.Now = _clock.Now.AddSeconds(29);
        rooms.ProcessExpiredActions();
        Assert.That(rooms.SyncRoom("b").Rematch!.Needed, Is.EqualTo(2));

        _clock.Now = _clock.Now.AddSeconds(1);
        rooms.ProcessExpiredActions();
        var again = rooms.SyncRoom("b");
        Assert.Multiple(() =>
        {
            Assert.That(again.Game!.Phase, Is.EqualTo("Cutting"));
            Assert.That(again.Room.Players.Count(player => player.IsBot), Is.EqualTo(3));
            Assert.That(again.Room.Players.Single(player => player.IsHost).DisplayName, Is.EqualTo("Player B"));
        });
    }

    [Test]
    public void OneRefusalKeepsTheFinishedMatchAndTheHostCanStillGoToTheLobby()
    {
        var (rooms, _) = FinishedBelote();
        rooms.Rematch("b");
        _clock.Now = _clock.Now.AddMinutes(5);
        Assert.That(rooms.ProcessExpiredActions(), Is.Empty);
        Assert.That(rooms.SyncRoom("a").MatchScore!.MatchWinner, Is.Not.Null);

        Assert.That(rooms.ReturnToLobby("a").CanStart, Is.True);
        rooms.StartGame("a");
        PlayOut(rooms, "a");
        Assert.That(rooms.SyncRoom("a").Rematch!.Agreed, Is.Empty, "old votes went with the old match");
    }

    [Test]
    public void SpectatorsSeeTheVotesButHaveNone()
    {
        var (rooms, code) = FinishedBelote();
        Assert.That(rooms.Spectate("watcher", code).Rematch!.Needed, Is.EqualTo(2));
        Assert.Throws<InvalidOperationException>(() => rooms.Rematch("watcher"));
    }

    [Test]
    public void QuickGamesOfferARematchAndCupsDoNot([Values] bool cup)
    {
        var rooms = Belote();
        if (cup) rooms.FindCupMatch("a", "Player A", Guid.NewGuid(), new CupSchedule(new CupOptions()).Open("belote", _clock.Now)!);
        else rooms.FindMatch("a", "Player A");
        _clock.Now = _clock.Now.AddSeconds(20);
        rooms.ProcessQuickMatches();
        PlayOut(rooms, "a");

        if (cup)
        {
            Assert.That(rooms.SyncRoom("a").Rematch, Is.Null);
            Assert.Throws<InvalidOperationException>(() => rooms.Rematch("a"));
            return;
        }
        rooms.Rematch("a");
        Assert.That(rooms.SyncRoom("a").Game!.Phase, Is.EqualTo("Cutting"), "bots always agree");
        PlayOut(rooms, "a");
    }

    // ---- Santase ----

    private SantaseRooms FinishedSantase()
    {
        var rooms = new SantaseRooms(_clock, new RoomLifecycleOptions(), new ActionTimingOptions(), _recorder);
        rooms.Join("b", rooms.Create("a", "Player A").Snapshot.Code, "Player B");
        rooms.SetAccount("a", new PlayerAccount(Guid.NewGuid(), null));
        rooms.SetAccount("b", new PlayerAccount(Guid.NewGuid(), null));
        rooms.Start("a");
        Assert.Throws<InvalidOperationException>(() => rooms.Rematch("a"));
        PlayOut(rooms, "a");
        return rooms;
    }

    private void PlayOut(SantaseRooms rooms, string viewer)
    {
        for (var step = 0; step < 5000 && rooms.Sync(viewer).Phase != "Complete"; step++)
        {
            _clock.Now = _clock.Now.AddSeconds(61);
            rooms.Tick();
        }
        Assert.That(rooms.Sync(viewer).Phase, Is.EqualTo("Complete"));
    }

    [Test]
    public void SantaseStartsAgainOnceBothAgreeAndEachMatchIsRecorded()
    {
        var rooms = FinishedSantase();
        rooms.Rematch("b");
        Assert.That(rooms.Sync("a").Rematch, Has.Property("Agreed").EqualTo(new[] { "1" }).And.Property("Needed").EqualTo(2));
        rooms.Rematch("a");
        var again = rooms.Sync("a");
        Assert.Multiple(() =>
        {
            Assert.That(again.Phase, Is.EqualTo("Playing"));
            Assert.That(again.Score, Is.EqualTo(new[] { 0, 0 }));
            Assert.That(again.History, Is.Empty);
            Assert.That(again.Rematch, Is.Null);
        });
        PlayOut(rooms, "a");
        Assert.That(rooms.Sync("a").Rematch!.Agreed, Is.Empty);
        Assert.That(_recorder.Matches, Has.Count.EqualTo(2));
    }

    [Test]
    public void SantaseHasNoRematchWithoutTheOpponent([Values] bool leave)
    {
        var rooms = FinishedSantase();
        rooms.Tick();
        rooms.Rematch("a");
        rooms.Disconnect("b", leave);
        _clock.Now = _clock.Now.AddSeconds(30);
        var changed = rooms.Tick();
        Assert.That(rooms.Sync("a"), Has.Property("Phase").EqualTo("Complete").And.Property("Rematch").Null);
        Assert.Throws<InvalidOperationException>(() => rooms.Rematch("a"));
        if (!leave) Assert.That(changed, Is.Not.Empty, "the table is told that the offer is gone");
    }

    // ---- Poker ----

    private PokerRooms FinishedPoker(int people = 3)
    {
        var rooms = new PokerRooms(_clock, new RoomLifecycleOptions(), _recorder);
        var code = rooms.Create("a", "Player A").Snapshot.Code;
        foreach (var name in new[] { "b", "c" }.Take(people - 1)) rooms.Join(name, code, "Player " + name.ToUpperInvariant());
        rooms.Configure("a", 5000, 50);
        rooms.Start("a");
        Assert.Throws<InvalidOperationException>(() => rooms.Rematch("a"));
        PlayOut(rooms);
        return rooms;
    }

    // Everyone goes all in until one player has every chip.
    private void PlayOut(PokerRooms rooms)
    {
        for (var step = 0; step < 5000 && rooms.Sync("a").Phase != "Complete"; step++)
        {
            foreach (var player in new[] { "a", "b", "c" })
            {
                PokerSnapshot view;
                try { view = rooms.Sync(player); } catch (InvalidOperationException) { continue; }
                if (view.ActorSeat != view.YourSeat || view.Phase is "Results" or "Complete") continue;
                try { rooms.Act(player, "Raise", view.MaximumRaiseTo); }
                catch (Exception error) when (error is InvalidOperationException or ArgumentException)
                { rooms.Act(player, view.ToCall > 0 ? "Call" : "Check", 0); }
            }
            _clock.Now = _clock.Now.AddSeconds(6);
            rooms.Tick();
        }
        Assert.That(rooms.Sync("a").Phase, Is.EqualTo("Complete"));
    }

    [Test]
    public void PokerStartsAgainWithTheSameChipsAndStakes()
    {
        var rooms = FinishedPoker();
        rooms.Rematch("a");
        rooms.Rematch("c");
        Assert.That(rooms.Sync("b").Rematch, Has.Property("Agreed").EquivalentTo(new[] { "0", "2" }).And.Property("Needed").EqualTo(3));
        rooms.Rematch("b");
        var again = rooms.Sync("a");
        Assert.Multiple(() =>
        {
            Assert.That(again.HandNumber, Is.EqualTo(1));
            Assert.That(again.SmallBlind, Is.EqualTo(50));
            Assert.That(again.Players.Sum(player => player.Chips + player.Bet), Is.EqualTo(15000));
            Assert.That(again.Rematch, Is.Null);
        });
    }

    [Test]
    public void PokerGoesOnWithoutWhoeverLeft()
    {
        var rooms = FinishedPoker();
        rooms.Rematch("b");
        rooms.Rematch("c");
        rooms.Disconnect("a", leave: true);
        rooms.Tick();
        var again = rooms.Sync("b");
        Assert.Multiple(() =>
        {
            Assert.That(again.Phase, Is.Not.EqualTo("Complete"));
            Assert.That(again.Players, Has.Count.EqualTo(2));
            Assert.That(again.Players.Count(player => player.IsHost), Is.EqualTo(1));
        });
    }

    [Test]
    public void OnePersonAloneHasNoPokerRematch()
    {
        var rooms = FinishedPoker(people: 2);
        rooms.Rematch("a");
        rooms.Disconnect("b", leave: true);
        rooms.Tick();
        Assert.That(rooms.Sync("a"), Has.Property("Phase").EqualTo("Complete").And.Property("Rematch").Null);
    }

    [Test]
    public void PokerSeatsCarryTheirPlayersPage()
    {
        var rooms = new PokerRooms(_clock, new RoomLifecycleOptions(), _recorder);
        rooms.Create("a", "Player A");
        var page = Guid.NewGuid();
        rooms.SetAccount("a", new PlayerAccount(Guid.NewGuid(), null) { PublicId = page });
        Assert.That(rooms.Sync("a").Players.Single().PlayerId, Is.EqualTo(page));
    }
}
