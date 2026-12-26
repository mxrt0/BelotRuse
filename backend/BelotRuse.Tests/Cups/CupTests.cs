using BelotRuse.Api.Accounts;
using BelotRuse.Api.Cups;
using BelotRuse.Api.Rooms;
using BelotRuse.Api.Santase;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using NUnit.Framework;

namespace BelotRuse.Tests.Cups;

public sealed class CupTests
{
    private sealed class Clock : TimeProvider
    {
        // Sunday 6 January 2030, 20:30 in Sofia (UTC+2 in winter): half an hour into the Belote cup.
        public DateTimeOffset Now = new(2030, 1, 6, 18, 30, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class Recorder : IMatchRecorder
    {
        public List<MatchRecord> Matches { get; } = [];
        public void Record(MatchRecord match) => Matches.Add(match);
    }

    private Clock _clock = new();
    private Recorder _recorder = new();
    private readonly CupSchedule _schedule = new(new CupOptions());

    [SetUp]
    public void Fresh()
    {
        _clock = new Clock();
        _recorder = new Recorder();
    }

    private RoomManager Belote()
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        return new RoomManager(deals, new BiddingService(deals), new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements), announcements, new DropCardsService(),
            new RuseScoringOptions(), _clock, new ActionTimingOptions { QuickMatchSeconds = 20 },
            new RoomLifecycleOptions { AbandonedMinutes = 1_000_000 }, _recorder);
    }

    private CupWindow BeloteCup => _schedule.Open("belote", _clock.Now)!;

    // ---- Schedule ----

    [Test]
    public void TheDefaultScheduleOpensBeloteOnSundayEveningSofiaTime()
    {
        var cup = BeloteCup;
        Assert.Multiple(() =>
        {
            Assert.That(cup.Id, Is.EqualTo("belote-2030-01-06"));
            Assert.That(cup.StartsAt, Is.EqualTo(new DateTimeOffset(2030, 1, 6, 18, 0, 0, TimeSpan.Zero)));
            Assert.That(cup.EndsAt, Is.EqualTo(new DateTimeOffset(2030, 1, 6, 19, 30, 0, TimeSpan.Zero)));
            Assert.That(_schedule.Open("santase", _clock.Now), Is.Null);
            Assert.That(_schedule.Next("belote", _clock.Now)!.Id, Is.EqualTo("belote-2030-01-13"));
            Assert.That(_schedule.Previous("belote", _clock.Now)!.Id, Is.EqualTo("belote-2029-12-30"));
            Assert.That(_schedule.Next("santase", _clock.Now)!.Id, Is.EqualTo("santase-2030-01-12"));
        });
    }

    [Test]
    public void SummerTimeKeepsTheLocalStartTime()
    {
        // 30 June 2030 is a Sunday; Sofia is UTC+3 in summer.
        var cup = _schedule.Find("belote-2030-06-30")!;
        Assert.That(cup.StartsAt, Is.EqualTo(new DateTimeOffset(2030, 6, 30, 17, 0, 0, TimeSpan.Zero)));
    }

    [Test]
    public void OnlyIdsTheScheduleHasAreFound()
    {
        Assert.Multiple(() =>
        {
            Assert.That(_schedule.Find("belote-2030-01-06"), Is.EqualTo(BeloteCup));
            Assert.That(_schedule.Find("belote-2030-01-07"), Is.Null, "a Monday");
            Assert.That(_schedule.Find("poker-2030-01-06"), Is.Null);
            Assert.That(_schedule.Find("nonsense"), Is.Null);
        });
    }

    [Test]
    public void TheWindowIsHalfOpenAndADisabledScheduleHasNoCups()
    {
        Assert.Multiple(() =>
        {
            Assert.That(BeloteCup.IsOpen(BeloteCup.StartsAt), Is.True);
            Assert.That(BeloteCup.IsOpen(BeloteCup.EndsAt), Is.False);
            Assert.That(new CupSchedule(new CupOptions { Enabled = false }).Open("belote", _clock.Now), Is.Null);
        });
    }

    [Test]
    public void ConfiguredSlotsReplaceTheDefaults()
    {
        var schedule = new CupSchedule(new CupOptions
        {
            Schedule = [new CupSlot { Game = "belote", Day = DayOfWeek.Wednesday, Start = "19:15", Minutes = 30 }]
        });
        Assert.Multiple(() =>
        {
            Assert.That(schedule.Open("belote", _clock.Now), Is.Null);
            Assert.That(schedule.Next("belote", _clock.Now)!.Id, Is.EqualTo("belote-2030-01-09"));
            Assert.That(schedule.Next("santase", _clock.Now), Is.Null);
        });
    }

    // ---- Scoring ----

    [Test]
    public void AWinIsTwoAWinAfterAWinIsThreeAndALossResetsTheStreak()
    {
        Assert.Multiple(() =>
        {
            Assert.That(CupScoring.After(true, 0), Is.EqualTo((2, 1)));
            Assert.That(CupScoring.After(true, 1), Is.EqualTo((3, 2)));
            Assert.That(CupScoring.After(true, 5), Is.EqualTo((3, 6)));
            Assert.That(CupScoring.After(false, 3), Is.EqualTo((0, 0)));
            Assert.That(new[] { 1, 2, 3, 4 }.Select(CupScoring.PrizeDays), Is.EqualTo(new[] { 30, 7, 7, 0 }));
        });
    }

    // ---- Belote cup quick match ----

    [Test]
    public void CupPlayersAreNeverSeatedWithOrdinaryQuickMatchPlayers()
    {
        var rooms = Belote();
        rooms.FindCupMatch("c1", "Cup1", Guid.NewGuid(), BeloteCup);
        rooms.FindMatch("q1", "Player Q1");
        rooms.FindCupMatch("c2", "Cup2", Guid.NewGuid(), BeloteCup);
        rooms.FindMatch("q2", "Player Q2");
        rooms.FindMatch("q3", "Player Q3");
        rooms.FindMatch("q4", "Player Q4");

        var ordinary = rooms.ProcessQuickMatches().Single();
        Assert.Multiple(() =>
        {
            Assert.That(ordinary.Sessions.Keys, Is.EquivalentTo(new[] { "q1", "q2", "q3", "q4" }));
            Assert.That(ordinary.Sessions["q1"].Room.CupId, Is.Null);
        });

        _clock.Now = _clock.Now.AddSeconds(20);
        var cup = rooms.ProcessQuickMatches().Single();
        Assert.Multiple(() =>
        {
            Assert.That(cup.Sessions.Keys, Is.EquivalentTo(new[] { "c1", "c2" }));
            Assert.That(cup.Sessions["c1"].Room.CupId, Is.EqualTo("belote-2030-01-06"));
            Assert.That(cup.Sessions["c1"].Room.Players.Count(player => player.IsBot), Is.EqualTo(2));
            Assert.That(cup.Sessions["c1"].Room.RuleSet, Is.EqualTo("ruse"));
            Assert.That(cup.Sessions["c1"].Room.IsCustomRules, Is.False);
        });
    }

    [Test]
    public void NobodyCanTakeABotsSeatInACupGame()
    {
        var rooms = Belote();
        rooms.FindCupMatch("c1", "Cup1", Guid.NewGuid(), BeloteCup);
        _clock.Now = _clock.Now.AddSeconds(20);
        var code = rooms.ProcessQuickMatches().Single().RoomCode;

        Assert.Throws<InvalidOperationException>(() => rooms.JoinRoom("late", code, "Late"));
        Assert.That(rooms.GetSnapshot(code).Players.Count(player => player.IsBot), Is.EqualTo(3));
    }

    [Test]
    public void TheCupQueueClosesWithTheCup()
    {
        var rooms = Belote();
        var cup = BeloteCup;
        _clock.Now = cup.EndsAt;
        Assert.Throws<InvalidOperationException>(() => rooms.FindCupMatch("c1", "Cup1", Guid.NewGuid(), cup));
    }

    [Test]
    public void AFinishedCupGameIsRecordedForTheCupWithTheQueuedAccounts()
    {
        var rooms = Belote();
        var me = Guid.NewGuid();
        rooms.FindCupMatch("c1", "Cup1", me, BeloteCup);
        _clock.Now = _clock.Now.AddSeconds(20);
        rooms.ProcessQuickMatches();
        // A token check that fails later doesn't unlink the cup seat.
        rooms.SetAccount("c1", null);

        for (var step = 0; step < 50_000 && _recorder.Matches.Count == 0; step++)
        {
            _clock.Now = _clock.Now.AddSeconds(31);
            rooms.ProcessExpiredActions();
        }

        var match = _recorder.Matches.Single();
        Assert.Multiple(() =>
        {
            Assert.That(match.Cup?.Id, Is.EqualTo("belote-2030-01-06"), "it counts even though it ended after the cup closed");
            Assert.That(match.HasBots, Is.True);
            Assert.That(match.Seats.Single(seat => !seat.IsBot).UserId, Is.EqualTo(me));
        });
    }

    [Test]
    public void LeavingACupGameWithBotsStillEndsTheStreak()
    {
        var rooms = Belote();
        var me = Guid.NewGuid();
        rooms.FindCupMatch("c1", "Cup1", me, BeloteCup);
        _clock.Now = _clock.Now.AddSeconds(20);
        rooms.ProcessQuickMatches();
        Assert.That(rooms.SyncRoom("c1").LeavingIsALoss, Is.True);
        rooms.LeaveRoom("c1");

        var match = _recorder.Matches.Single();
        Assert.That(match.Cup?.Id, Is.EqualTo(BeloteCup.Id));
        Assert.That(match.Seats.Single(seat => seat.UserId == me), Has.Property("Left").True.And.Property("Place").EqualTo(2));
        Assert.That(match.Seats.Select(match.CountsFor), Is.All.False, "bots played, so only the cup sees it");
    }

    // ---- Santase cup quick match ----

    [Test]
    public void SantaseCupPlayersArePairedOnlyWithEachOtherAndRecordedForTheCup()
    {
        var rooms = new SantaseRooms(_clock, new RoomLifecycleOptions(), new ActionTimingOptions { QuickMatchSeconds = 20 }, _recorder);
        // Saturday 12 January 2030, 20:10 in Sofia.
        _clock.Now = new DateTimeOffset(2030, 1, 12, 18, 10, 0, TimeSpan.Zero);
        var cup = _schedule.Open("santase", _clock.Now)!;
        var me = Guid.NewGuid();
        rooms.FindCupMatch("c1", "Ана", me, cup);
        rooms.FindMatch("q1", "Боян");
        Assert.That(rooms.ProcessQuickMatches(), Is.Empty);
        Assert.Throws<InvalidOperationException>(() => rooms.FindCupMatch("c2", "Вера", Guid.NewGuid(), BeloteCupAt(cup.StartsAt)));

        _clock.Now = _clock.Now.AddSeconds(20);
        var found = rooms.ProcessQuickMatches();
        Assert.That(found, Has.Count.EqualTo(2), "each gets a bot rather than the other");
        Assert.That(rooms.Sync("c1").CupId, Is.EqualTo(cup.Id));
        Assert.That(rooms.Sync("q1").CupId, Is.Null);

        for (var step = 0; step < 5000 && rooms.Sync("c1").Phase != "Complete"; step++)
        {
            _clock.Now = _clock.Now.AddSeconds(61);
            rooms.Tick();
        }
        var match = _recorder.Matches.Single(match => match.Seats.Any(seat => seat.UserId == me));
        Assert.That(match.Cup?.Id, Is.EqualTo(cup.Id));
    }

    // A Belote window, which the Santase queue must refuse.
    private CupWindow BeloteCupAt(DateTimeOffset at) => new("belote-x", "belote", at, at.AddHours(1));

    // ---- Standings and trophies ----

    private static MatchRecord Game(CupWindow cup, params (Guid? User, string Name, int Place)[] seats) =>
        new(MatchRecord.Belote, true, seats.Select((seat, index) =>
            new MatchSeat(index, seat.User, seat.Name, seat.User is null, index % 2, seat.Place)).ToArray(), [151, 90]) { Cup = cup };

    [Test]
    public async Task StandingsAddStreaksAndRankByPointsThenWinsThenFewerGames()
    {
        var store = new InMemoryCupStore();
        var cup = BeloteCup;
        var (ana, boris, vera) = (Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());

        // Ana wins three in a row: 2 + 3 + 3. Boris wins, loses, wins: 2 + 0 + 2. Vera loses once.
        await store.Record(cup, Game(cup, (ana, "Ана", 1), (null, "Бот", 2), (boris, "Борис", 1), (vera, "Вера", 2)), default);
        await store.Record(cup, Game(cup, (ana, "Ана", 1), (boris, "Борис", 2)), default);
        await store.Record(cup, Game(cup, (ana, "Ана", 1), (boris, "Борис", 1)), default);

        var rows = await store.Standings(cup.Id, 20, default);
        Assert.Multiple(() =>
        {
            Assert.That(rows.Select(row => (row.Name, row.Points, row.Games, row.Wins)), Is.EqualTo(new[]
            {
                ("Ана", 8, 3, 3), ("Борис", 4, 3, 2), ("Вера", 0, 1, 0)
            }));
            Assert.That(rows.Select(row => row.Place), Is.EqualTo(new[] { 1, 2, 3 }));
        });
        Assert.That((await store.Standing(cup.Id, boris, default))!.Place, Is.EqualTo(2));
    }

    [Test]
    public async Task FinalizingAwardsTheTopThreeWithPointsOnceAndFreezesTheCup()
    {
        var store = new InMemoryCupStore();
        var cup = BeloteCup;
        var (ana, boris, vera) = (Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
        await store.Record(cup, Game(cup, (ana, "Ана", 1), (boris, "Борис", 1), (vera, "Вера", 2)), default);
        await store.Record(cup, Game(cup, (ana, "Ана", 1)), default);

        Assert.That(await store.Finalize(cup, default), Is.True);
        Assert.That(await store.Finalize(cup, default), Is.False);
        await store.Record(cup, Game(cup, (vera, "Вера", 1)), default);

        Assert.Multiple(async () =>
        {
            Assert.That((await store.Awards(ana, default)).Single(), Is.EqualTo(new CupAward(cup.Id, "belote", 1, cup.StartsAt, 30)));
            Assert.That((await store.Awards(boris, default)).Single().Place, Is.EqualTo(2));
            Assert.That(await store.Awards(vera, default), Is.Empty, "no points, no trophy");
            Assert.That((await store.Standing(cup.Id, vera, default))!.Games, Is.EqualTo(1), "games after the end don't count");
        });
    }

    [Test]
    public async Task TheFinalizerWaitsForGamesToFinish()
    {
        var store = new InMemoryCupStore();
        var cup = BeloteCup;
        var ana = Guid.NewGuid();
        await store.Record(cup, Game(cup, (ana, "Ана", 1)), default);
        var finalizer = new CupFinalizer(store, _schedule, _clock, Microsoft.Extensions.Logging.Abstractions.NullLogger<CupFinalizer>.Instance);

        _clock.Now = cup.EndsAt.AddMinutes(29);
        await finalizer.FinalizeDue(default);
        Assert.That(await store.Awards(ana, default), Is.Empty);

        _clock.Now = cup.EndsAt.AddMinutes(30);
        await finalizer.FinalizeDue(default);
        Assert.That(await store.Awards(ana, default), Has.Count.EqualTo(1));
    }

    [Test]
    public async Task TheBoardShowsTheOpenCupAndMarksTheViewerWithoutSendingIds()
    {
        var store = new InMemoryCupStore();
        var cup = BeloteCup;
        var (ana, boris) = (Guid.NewGuid(), Guid.NewGuid());
        await store.Record(cup, Game(cup, (ana, "Ана", 1), (boris, "Борис", 2)), default);
        var board = new CupBoard(store, _schedule, _clock);

        var view = await board.Get(boris, default);
        var belote = view.Games.Single(game => game.Game == "belote");
        Assert.Multiple(() =>
        {
            Assert.That(view.Enabled, Is.True);
            Assert.That(belote.Current!.Id, Is.EqualTo(cup.Id));
            Assert.That(belote.Standings.Select(row => (row.Name, row.IsYou)), Is.EqualTo(new[] { ("Ана", false), ("Борис", true) }));
            Assert.That(belote.You!.Place, Is.EqualTo(2));
            Assert.That(typeof(CupRow).GetProperties().Select(property => property.PropertyType), Has.None.EqualTo(typeof(Guid)));
            Assert.That(view.Games.Single(game => game.Game == "santase").Current, Is.Null);
        });

        // After the cup closes, the board shows it as the previous cup with its winners.
        _clock.Now = cup.EndsAt.AddHours(1);
        var later = (await new CupBoard(store, _schedule, _clock).Get(null, default)).Games.Single(game => game.Game == "belote");
        Assert.Multiple(() =>
        {
            Assert.That(later.Current, Is.Null);
            Assert.That(later.Previous!.Id, Is.EqualTo(cup.Id));
            Assert.That(later.Winners.Select(row => row.Name), Is.EqualTo(new[] { "Ана" }));
            Assert.That(later.You, Is.Null);
        });
    }

    [Test]
    public void TheMigrationCreatesTheCupTablesWithCascadesAndRowSecurity()
    {
        var sql = DatabaseMigrator.Embedded().Single(migration => migration.Id == "009_cups").Sql;
        Assert.Multiple(() =>
        {
            foreach (var table in new[] { "cups", "cup_entries", "cup_awards" })
            {
                Assert.That(sql, Does.Contain($"create table if not exists public.{table}"));
                Assert.That(sql, Does.Contain($"alter table public.{table} enable row level security"));
            }
            Assert.That(sql.Split("references auth.users (id) on delete cascade").Length - 1, Is.EqualTo(2));
            Assert.That(sql, Does.Contain("check (game in ('belote', 'santase'))"));
        });
    }
}
