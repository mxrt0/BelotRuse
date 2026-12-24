using BelotRuse.Api.Accounts;
using Microsoft.Extensions.Logging.Abstractions;

namespace BelotRuse.Tests.Accounts;

[TestFixture]
public sealed class ChallengeTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 6, 12, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class Notifier : IAchievementNotifier
    {
        public List<string> Told { get; } = [];
        public Task Tell(IReadOnlyList<EarnedAchievement> earned) { lock (Told) Told.AddRange(earned.Select(item => item.Id)); return Task.CompletedTask; }
        public Task Tell(CompletedChallenge completed) { lock (Told) Told.Add($"{completed.Id}:{completed.Streak}"); return Task.CompletedTask; }
    }

    private static readonly DateOnly Monday = new(2030, 1, 7);
    private readonly Guid _me = Guid.NewGuid();
    private readonly ChallengeCalendar _calendar = new();

    private static Challenge Goal(string id) => ChallengeRules.All.Single(item => item.Id == id);
    private static DateOnly DayOf(string id) => Enumerable.Range(0, ChallengeRules.All.Count).Select(day => Monday.AddDays(day)).Single(day => ChallengeRules.For(day).Id == id);

    private MatchRecord Game(string game, int place = 1, int players = 2, bool bots = true, int[]? scores = null, bool left = false, bool counted = true, int closed = 0) =>
        new(game, bots, [
            new MatchSeat(0, _me, "Аз", false, game == MatchRecord.Belote ? 0 : null, place)
                { Left = left, Counted = counted, Feats = new Dictionary<Feat, int> { [Feat.ClosedDeal] = closed } },
            .. Enumerable.Range(1, players - 1).Select(seat => new MatchSeat(seat, null, "Гост", false, null, place == 1 ? 2 : 1))], scores);

    private int Gain(string id, MatchRecord match) => ChallengeRules.Gain(Goal(id), match, match.Seats[0]);

    [Test]
    public void NoGameComesThreeDaysRunningAndEveryGoalComesUp()
    {
        // Two years, so the list also wraps around.
        var days = Enumerable.Range(0, 730).Select(day => ChallengeRules.For(Monday.AddDays(day))).ToArray();
        for (var day = 2; day < days.Length; day++)
            Assert.That(days[day].Game is { } game && days[day - 1].Game == game && days[day - 2].Game == game, Is.False, days[day].Id);
        Assert.That(days.Select(item => item.Id).Distinct().Count(), Is.EqualTo(ChallengeRules.All.Count));
        Assert.That(ChallengeRules.All.Select(item => item.Id), Is.Unique);
        Assert.That(ChallengeRules.All.Count % 7, Is.Not.Zero, "a weekday must not always bring the same goal");
    }

    // Winter is UTC+2, summer UTC+3. The clocks change on 31 March and 27 October 2030.
    [TestCase("2030-01-06T21:59:59Z", "2030-01-06", "2030-01-06T22:00:00Z")]
    [TestCase("2030-01-06T22:00:00Z", "2030-01-07", "2030-01-07T22:00:00Z")]
    [TestCase("2030-07-06T20:59:59Z", "2030-07-06", "2030-07-06T21:00:00Z")]
    [TestCase("2030-07-06T21:00:00Z", "2030-07-07", "2030-07-07T21:00:00Z")]
    [TestCase("2030-03-31T12:00:00Z", "2030-03-31", "2030-03-31T21:00:00Z")]
    [TestCase("2030-10-27T12:00:00Z", "2030-10-27", "2030-10-27T22:00:00Z")]
    public void TheDayChangesAtMidnightInSofia(string now, string day, string ends)
    {
        Assert.That(_calendar.Day(DateTimeOffset.Parse(now)), Is.EqualTo(DateOnly.Parse(day)));
        Assert.That(_calendar.EndOf(DateOnly.Parse(day)), Is.EqualTo(DateTimeOffset.Parse(ends)));
    }

    // Days counted back from today (0).
    [TestCase(new int[0], 0, 0)]
    [TestCase(new[] { 0 }, 1, 1)]
    [TestCase(new[] { 1 }, 1, 1, Description = "yesterday's run is alive until midnight")]
    [TestCase(new[] { 2, 3 }, 0, 2)]
    [TestCase(new[] { 0, 1, 2, 4, 5, 6, 7 }, 3, 4)]
    [TestCase(new[] { 1, 2, 3 }, 3, 3)]
    public void AStreakIsDaysInARow(int[] ago, int current, int best) =>
        Assert.That(ChallengeRules.Streak(ago.Select(days => Monday.AddDays(-days)), Monday), Is.EqualTo(new ChallengeStreak(current, best)));

    [Test]
    public void EachGoalCountsWhatItSays()
    {
        Assert.Multiple(() =>
        {
            Assert.That(Gain("belote-win", Game(MatchRecord.Belote)), Is.EqualTo(1), "with bots too");
            Assert.That(Gain("belote-win", Game(MatchRecord.Belote, place: 2)), Is.Zero);
            Assert.That(Gain("belote-win", Game(MatchRecord.Santase)), Is.Zero, "another game");
            Assert.That(Gain("any-win", Game(MatchRecord.Santase)), Is.EqualTo(1));
            Assert.That(Gain("two-games", Game(MatchRecord.Poker, place: 2)), Is.EqualTo(1));
            Assert.That(Gain("belote-points", Game(MatchRecord.Belote, place: 2, scores: [100, 151])), Is.EqualTo(1), "also in a loss");
            Assert.That(Gain("belote-points", Game(MatchRecord.Belote, place: 2, scores: [99, 151])), Is.Zero);
            Assert.That(Gain("poker-final", Game(MatchRecord.Poker, place: 2, players: 3)), Is.EqualTo(1));
            Assert.That(Gain("poker-final", Game(MatchRecord.Poker, place: 3, players: 3)), Is.Zero);
            Assert.That(Gain("poker-final", Game(MatchRecord.Poker, place: 1, players: 2)), Is.Zero, "two players are always the last two");
            Assert.That(Gain("santase-closed", Game(MatchRecord.Santase, place: 2, closed: 1)), Is.EqualTo(1));
            Assert.That(Gain("santase-closed", Game(MatchRecord.Santase)), Is.Zero);
        });
    }

    [Test]
    public void LeavingAddsNothingAndStayingCounts()
    {
        Assert.Multiple(() =>
        {
            Assert.That(Gain("belote-game", Game(MatchRecord.Belote, place: 2, bots: false, left: true)), Is.Zero);
            Assert.That(Gain("belote-game", Game(MatchRecord.Belote, place: 2, bots: false, counted: false)), Is.EqualTo(1), "stayed after a partner left");
            Assert.That(Gain("santase-win", Game(MatchRecord.Santase, bots: false, counted: false)), Is.Zero, "the other left before a deal was finished");
            Assert.That(Gain("santase-two", Game(MatchRecord.Santase, bots: false, counted: false)), Is.Zero);
        });
    }

    [Test]
    public async Task ProgressAddsUpWithinADayOnly()
    {
        var store = new InMemoryChallengeStore(TimeProvider.System);
        var day = DayOf("two-games");
        Assert.That(await store.Record(Game(MatchRecord.Poker), day, default), Is.Empty);
        Assert.That(await store.For(_me, day, default), Is.EqualTo(new ChallengeProgress(1, false, 0, 0)));
        Assert.That((await store.For(_me, day.AddDays(1), default)).Progress, Is.Zero);
        Assert.That(await store.Record(Game(MatchRecord.Santase), day, default), Is.EqualTo(new[] { new CompletedChallenge(_me, "two-games", 1) }));
        Assert.That(await store.Record(Game(MatchRecord.Santase), day, default), Is.Empty, "completed once");
        Assert.That(await store.For(_me, day, default), Is.EqualTo(new ChallengeProgress(2, true, 1, 1)));
    }

    [Test]
    public async Task ThirtyDaysThroughTheRecorderEarnBothStreaks()
    {
        var clock = new Clock();
        var (store, achievements, notifier) = (new InMemoryChallengeStore(clock), new InMemoryAchievementStore(clock), new Notifier());
        var recorder = new QueuedMatchRecorder(new InMemoryMatchStore(), NullLogger<QueuedMatchRecorder>.Instance, null, achievements, notifier, store, _calendar, clock);
        // The clock has moved on long before the queue is read: each game must still count for the day it ended.
        for (var day = 0; day < 30; day++, clock.Now = clock.Now.AddDays(1))
            for (var game = 0; game < 2; game++)
                recorder.Record(Game(ChallengeRules.For(_calendar.Day(clock.Now)).Game ?? MatchRecord.Santase, players: 3, scores: [151, 90], closed: 1));
        await recorder.StartAsync(default);
        for (var wait = 0; wait < 100 && !Has("daily-30"); wait++) await Task.Delay(50);
        await recorder.StopAsync(default);

        bool Has(string id) { lock (notifier.Told) return notifier.Told.Contains(id); }
        Assert.That(notifier.Told.Where(item => item.Contains(':')).Select(item => int.Parse(item.Split(':')[1])), Is.EqualTo(Enumerable.Range(1, 30)));
        Assert.That(notifier.Told.Where(item => item.StartsWith("daily-")), Is.EqualTo(new[] { "daily-7", "daily-30" }));

        // An unearned streak follows the current run; an earned one stays.
        var views = AchievementRules.WithStreak(await new InMemoryAchievementStore(clock).For(_me, default), 9);
        Assert.That(views.Where(view => view.Id.StartsWith("daily-")).Select(view => view.Progress), Is.EqualTo(new[] { 7, 9 }));
        Assert.That(AchievementRules.WithStreak(await achievements.For(_me, default), 0).Single(view => view.Id == "daily-30").Progress, Is.EqualTo(30));
    }
}
