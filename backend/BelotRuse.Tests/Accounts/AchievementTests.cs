using BelotRuse.Api.Accounts;
using BelotRuse.Api.Cups;
using BelotRuse.Api.Poker;
using BelotRuse.Api.Rooms;
using BelotRuse.Api.Santase;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Match;
using BelotRuse.Game.Poker;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using Microsoft.Extensions.Logging.Abstractions;

namespace BelotRuse.Tests.Accounts;

[TestFixture]
public sealed class AchievementTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 6, 12, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class Recorder : IMatchRecorder
    {
        public List<MatchRecord> Matches { get; } = [];
        public void Record(MatchRecord match) => Matches.Add(match);
    }

    private sealed class Notifier : IAchievementNotifier
    {
        public TaskCompletionSource<IReadOnlyList<EarnedAchievement>> Told { get; } = new();
        public Task Tell(IReadOnlyList<EarnedAchievement> earned)
        {
            Told.TrySetResult(earned);
            return Task.CompletedTask;
        }
        public Task Tell(CompletedChallenge completed) => Task.CompletedTask;
    }

    private readonly Guid _me = Guid.NewGuid();
    private Clock _clock = new();
    private InMemoryAchievementStore _store = null!;

    [SetUp]
    public void Fresh()
    {
        _clock = new Clock();
        _store = new InMemoryAchievementStore(_clock);
    }

    private MatchRecord Game(string game, int place, bool bots = false, int[]? scores = null, Feat? feat = null, int times = 1, int players = 2) =>
        new(game, bots, [
            new MatchSeat(0, _me, "Аз", false, null, place) { Feats = feat is { } done ? new Dictionary<Feat, int> { [done] = times } : [] },
            .. Enumerable.Range(1, players - 1).Select(seat => new MatchSeat(seat, null, "Гост", false, null, place == 1 ? 2 : 1))], scores);

    private async Task<string[]> Play(MatchRecord match) => [.. (await _store.Record(match, default)).Select(item => item.Id)];
    private async Task<AchievementView> Mine(string id) => (await _store.For(_me, default)).Single(item => item.Id == id);

    [Test]
    public async Task TheFirstWinIsEarnedOnceWithItsDate()
    {
        Assert.That(await Play(Game(MatchRecord.Belote, 1, scores: [151, 90])), Is.EquivalentTo(new[] { "first-game", "first-win" }));
        var earnedAt = _clock.Now;
        _clock.Now = _clock.Now.AddDays(1);
        Assert.That(await Play(Game(MatchRecord.Belote, 1, scores: [151, 90])), Is.Empty);
        Assert.That((await Mine("first-win")).EarnedAt, Is.EqualTo(earnedAt));
        Assert.That((await Mine("belote-10")).Progress, Is.EqualTo(2));
        Assert.That((await Mine("santase-10")).Progress, Is.Zero, "another game's wins don't count");
    }

    [Test]
    public async Task GamesWithBotsCountOnlyForTheFirstGame()
    {
        Assert.That(await Play(Game(MatchRecord.Santase, 1, bots: true, scores: [11, 0], feat: Feat.ClosedDeal, times: 20)), Is.EqualTo(new[] { "first-game" }));
        Assert.That((await _store.For(_me, default)).Where(item => item.Progress > 0).Select(item => item.Id), Is.EqualTo(new[] { "first-game" }));
    }

    [Test]
    public async Task ALossEndsTheStreakButNotAfterItIsEarned()
    {
        for (var win = 0; win < 4; win++) await Play(Game(MatchRecord.Poker, 1));
        await Play(Game(MatchRecord.Belote, 2, scores: [151, 90]));
        Assert.That((await Mine("streak")).Progress, Is.Zero);
        for (var win = 0; win < 4; win++) Assert.That(await Play(Game(MatchRecord.Santase, 1, scores: [11, 5])), Has.No.Member("streak"));
        Assert.That(await Play(Game(MatchRecord.Poker, 1)), Has.Member("streak"));
        await Play(Game(MatchRecord.Poker, 2));
        Assert.That((await Mine("streak")).EarnedAt, Is.Not.Null);
    }

    [TestCase("belote-capot", MatchRecord.Belote, 2, Feat.Capot, 1)]
    [TestCase("belote-doubled", MatchRecord.Belote, 2, Feat.DoubledDeal, 5)]
    [TestCase("poker-hand", MatchRecord.Poker, 2, Feat.BigHand, 1)]
    [TestCase("santase-closed", MatchRecord.Santase, 2, Feat.ClosedDeal, 10)]
    public async Task FeatsCountEvenInALostGame(string id, string game, int place, Feat feat, int times) =>
        Assert.That(await Play(Game(game, place, scores: [90, 151], feat: feat, times: times)), Has.Member(id));

    [Test]
    public async Task BigWinsNeedTheirMargin()
    {
        Assert.That(await Play(Game(MatchRecord.Belote, 1, scores: [151, 50])), Has.No.Member("belote-rout"));
        Assert.That(await Play(Game(MatchRecord.Belote, 2, scores: [20, 151])), Has.No.Member("belote-rout"), "the loser gets nothing");
        Assert.That(await Play(Game(MatchRecord.Belote, 1, scores: [151, 49])), Has.Member("belote-rout"));
        Assert.That(await Play(Game(MatchRecord.Santase, 1, scores: [11, 1])), Has.No.Member("santase-shutout"));
        Assert.That(await Play(Game(MatchRecord.Santase, 1, scores: [12, 0])), Has.Member("santase-shutout"));
        Assert.That(await Play(Game(MatchRecord.Poker, 1, players: 5)), Has.No.Member("poker-table"));
        Assert.That(await Play(Game(MatchRecord.Poker, 1, players: 6)), Has.Member("poker-table"));
    }

    [Test]
    public async Task AFinishedCupAwardsItsTopThreeOnce()
    {
        var schedule = new CupSchedule(new CupOptions());
        _clock.Now = new DateTimeOffset(2030, 1, 6, 18, 30, 0, TimeSpan.Zero);
        var cup = schedule.Open("belote", _clock.Now)!;
        var cups = new InMemoryCupStore();
        var second = Guid.NewGuid();
        await cups.Record(cup, Game(MatchRecord.Belote, 1), default);
        await cups.Record(cup, Game(MatchRecord.Belote, 1), default);
        await cups.Record(cup, new MatchRecord(MatchRecord.Belote, false, [new MatchSeat(0, second, "Б", false, 0, 1)]), default);
        _clock.Now = cup.EndsAt.AddHours(1);

        var notifier = new Notifier();
        await new CupFinalizer(cups, schedule, _clock, NullLogger<CupFinalizer>.Instance, _store, notifier).FinalizeDue(default);
        Assert.That(await notifier.Told.Task, Is.EquivalentTo(new[]
        {
            new EarnedAchievement(_me, "cup"), new EarnedAchievement(_me, "cup-winner"), new EarnedAchievement(second, "cup")
        }));

        // A restarted server looks at the same cup again.
        var again = new Notifier();
        await new CupFinalizer(cups, schedule, _clock, NullLogger<CupFinalizer>.Instance, _store, again).FinalizeDue(default);
        Assert.That(again.Told.Task.IsCompleted, Is.False);
    }

    [Test]
    public async Task TheRecorderTellsThePlayerWhatTheyEarned()
    {
        var notifier = new Notifier();
        var recorder = new QueuedMatchRecorder(new InMemoryMatchStore(), NullLogger<QueuedMatchRecorder>.Instance, null, _store, notifier);
        await recorder.StartAsync(default);
        recorder.Record(Game(MatchRecord.Belote, 1, scores: [151, 90]));
        var earned = await notifier.Told.Task.WaitAsync(TimeSpan.FromSeconds(10));
        await recorder.StopAsync(default);
        Assert.That(earned.Select(item => item.Id), Is.EquivalentTo(new[] { "first-game", "first-win" }));
    }

    [Test]
    public void ABeloteMatchCountsItsCapotsAndDoubledDeals()
    {
        // Bots play whole matches, so the counts are compared with the score sheet.
        for (var round = 0; round < 5; round++)
        {
            var recorder = new Recorder();
            var deals = new DealService();
            var announcements = new AnnouncementService();
            var rooms = new RoomManager(deals, new BiddingService(deals), new TrickService(new PlayRules(), announcements),
                new ScoringService(new RuseScoringRules(), announcements), announcements, new DropCardsService(),
                new RuseScoringOptions(), _clock, new ActionTimingOptions(), new RoomLifecycleOptions { AbandonedMinutes = 1_000_000 }, recorder);
            rooms.CreateRoom("host", "Host");
            rooms.FillWithBots("host");
            rooms.StartGame("host");
            for (var step = 0; step < 50_000 && recorder.Matches.Count == 0; step++)
            {
                _clock.Now = _clock.Now.AddSeconds(31);
                rooms.ProcessExpiredActions();
            }
            var history = rooms.SyncRoom("host").DealHistory;
            int Count(int team, Feat feat) => recorder.Matches.Single().Seats.First(seat => seat.Team == team).Feats.GetValueOrDefault(feat);
            int Doubled(int team) => history.Count(deal => deal.Multiplier > 1 && deal.Outcome != "Hanging" &&
                (deal.Outcome == "Made") == (deal.CallerSeat is "North" or "South" ? team == (int)TeamId.NorthSouth : team == (int)TeamId.WestEast));
            Assert.Multiple(() =>
            {
                Assert.That(Count(0, Feat.Capot) + Count(1, Feat.Capot), Is.EqualTo(history.Count(deal => deal.IsCapot)));
                Assert.That(Count(0, Feat.DoubledDeal), Is.EqualTo(Doubled(0)));
                Assert.That(Count(1, Feat.DoubledDeal), Is.EqualTo(Doubled(1)));
            });
        }
    }

    [Test]
    public void ASantaseMatchCountsTheDealsWonAfterClosing()
    {
        var recorder = new Recorder();
        var rooms = new SantaseRooms(_clock, new RoomLifecycleOptions(), new ActionTimingOptions(), recorder);
        rooms.Join("guest", rooms.Create("host", "Host").Snapshot.Code, "Guest");
        rooms.Start("host");
        var expected = new int[2];
        for (var step = 0; step < 5000; step++)
        {
            var view = rooms.Sync("host");
            if (view.Phase is "DealOver" or "Complete")
            {
                if (view.Deal!.ClosedBy is { } closer && view.Deal.Result!.Winner == closer) expected[closer]++;
                if (view.Phase == "Complete") break;
            }
            else if (view.Deal!.ClosedBy is null && rooms.Sync(view.Deal.ToAct == 0 ? "host" : "guest").Deal!.Legal is { CanClose: true })
            {
                rooms.Act(view.Deal.ToAct == 0 ? "host" : "guest", "Close");
                continue;
            }
            _clock.Now = _clock.Now.AddSeconds(61);
            rooms.Tick();
        }
        var seats = recorder.Matches.Single().Seats;
        Assert.That(seats.Select(seat => seat.Feats[Feat.ClosedDeal]), Is.EqualTo(expected));
    }

    [Test]
    public void FourOfAKindOrBetterIsABigHand()
    {
        static PokerCard C(int rank, int suit = 0) => new(rank, suit);
        bool Big(params PokerCard[] cards) => PokerRooms.IsBigHand(PokerHandEvaluator.Evaluate(cards).Name);
        Assert.Multiple(() =>
        {
            Assert.That(Big(C(9), C(9, 1), C(9, 2), C(9, 3), C(2)), Is.True);
            Assert.That(Big(C(5), C(6), C(7), C(8), C(9)), Is.True);
            Assert.That(Big(C(10), C(11), C(12), C(13), C(14)), Is.True);
            Assert.That(Big(C(9), C(9, 1), C(9, 2), C(2, 3), C(2)), Is.False);
            Assert.That(PokerRooms.IsBigHand(null), Is.False);
        });
    }
}
