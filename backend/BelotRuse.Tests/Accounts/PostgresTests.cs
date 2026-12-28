using BelotRuse.Api.Accounts;
using BelotRuse.Api.Billing;
using BelotRuse.Api.Cups;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql;

namespace BelotRuse.Tests.Accounts;

/// <summary>
/// Runs the migrations and the busiest queries against a real, disposable Postgres. CI provides one through
/// TEST_DATABASE; without it these are skipped. Only a database on this machine is accepted, never the live one.
/// </summary>
[TestFixture]
public sealed class PostgresTests
{
    private static readonly DateTimeOffset Now = new(2030, 1, 6, 12, 0, 0, TimeSpan.Zero);
    private NpgsqlDataSource _database = null!;

    [OneTimeSetUp]
    public async Task Migrate()
    {
        var connection = Environment.GetEnvironmentVariable("TEST_DATABASE");
        if (string.IsNullOrEmpty(connection)) Assert.Ignore("TEST_DATABASE is not set.");
        Assert.That(new NpgsqlConnectionStringBuilder(connection).Host, Is.AnyOf("localhost", "127.0.0.1"));
        _database = NpgsqlDataSource.Create(AccountsOptions.WithPoolLimit(connection!));

        // Supabase provides auth.users; the tables only refer to its id.
        await Run("create schema if not exists auth; create table if not exists auth.users (id uuid primary key)");
        foreach (var round in new[] { "first start", "restart" })
        {
            using var migrator = new DatabaseMigrator(_database, NullLogger<DatabaseMigrator>.Instance);
            using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(30));
            await migrator.StartAsync(limit.Token);
            await migrator.ExecuteTask!.WaitAsync(limit.Token);
            Assert.That(await Count("select count(*) from public.schema_migrations"), Is.EqualTo(DatabaseMigrator.Embedded().Count), round);
        }
    }

    [OneTimeTearDown]
    public async Task Close()
    {
        if (_database is not null) await _database.DisposeAsync();
    }

    private async Task Run(string sql, params object[] values)
    {
        await using var command = _database.CreateCommand(sql);
        foreach (var value in values) command.Parameters.Add(new() { Value = value });
        await command.ExecuteNonQueryAsync();
    }

    private async Task<long> Count(string sql)
    {
        await using var command = _database.CreateCommand(sql);
        return (long)(await command.ExecuteScalarAsync())!;
    }

    private async Task<Guid> Account()
    {
        var id = Guid.NewGuid();
        await Run("insert into auth.users (id) values ($1)", id);
        return id;
    }

    [Test]
    public async Task AGameIsSavedForTheOthersWhenOnePlayerDeletedTheirAccount()
    {
        var (winner, loser, gone) = (await Account(), await Account(), Guid.NewGuid());
        var match = new MatchRecord(MatchRecord.Belote, HasBots: false,
        [
            new MatchSeat(0, winner, "Ана", false, 0, 1), new MatchSeat(1, loser, "Борис", false, 1, 2),
            new MatchSeat(2, gone, "Вики", false, 0, 1), new MatchSeat(3, null, "Гост", false, 1, 2)
        ], [151, 90]) { RuleSet = "ruse" };
        var store = new PostgresMatchStore(_database);
        await store.Save(match, default);

        var stats = await store.Stats(winner, 10, default);
        Assert.Multiple(() =>
        {
            Assert.That(stats.Recent, Has.Count.EqualTo(1));
            Assert.That(stats.BeloteRating, Is.Not.Null);
        });

        var cups = new PostgresCupStore(_database);
        var cup = new CupWindow($"test-{Guid.NewGuid():N}", "belote", Now, Now.AddMinutes(90));
        await cups.Record(cup, match, default);
        await cups.Record(cup, match, default);
        var standings = await cups.Standings(cup.Id, 10, default);
        Assert.Multiple(() =>
        {
            Assert.That(standings.Select(standing => standing.UserId), Is.EqualTo(new[] { winner, loser }));
            Assert.That(standings[0].Points, Is.EqualTo(CupScoring.Win + CupScoring.StreakWin));
            Assert.That(standings[0].Games, Is.EqualTo(2));
        });
    }

    [Test]
    public async Task NotificationDevicesFollowTheirOwnerAndGoWithTheAccount()
    {
        var (ana, boris) = (await Account(), await Account());
        var store = new Api.Social.PostgresPushStore(_database);
        static Api.Social.PushSubscription Device(Guid owner, int number) => new($"https://web.push.apple.com/{owner:N}-{number}", "key", "auth");
        var all = new Api.Social.PushChoices(true, true, true);
        for (var number = 0; number <= Api.Social.PushRules.MaxDevices; number++) await store.Save(ana, Device(ana, number), all, default);
        Assert.That(await store.Export(ana, default), Has.Count.EqualTo(Api.Social.PushRules.MaxDevices));
        Assert.That(await store.Choices(ana, Device(ana, 0).Endpoint, default), Is.Null, "the oldest went");

        // Changing the oldest one left keeps every device.
        await store.Save(ana, Device(ana, 1), new(false, false, true), default);
        Assert.That(await store.Export(ana, default), Has.Count.EqualTo(Api.Social.PushRules.MaxDevices));
        Assert.That(await store.Choices(ana, Device(ana, 1).Endpoint, default), Is.EqualTo(new Api.Social.PushChoices(false, false, true)));
        Assert.That(await store.Devices(ana, Api.Social.PushKind.Invites, default), Has.Count.EqualTo(Api.Social.PushRules.MaxDevices - 1));

        await store.Save(ana, Device(ana, 2) with { Language = "en" }, all, default);
        await store.SetLanguage(ana, Device(ana, 3).Endpoint, "en", default);
        Assert.That((await store.Devices(ana, Api.Social.PushKind.Invites, default)).Count(item => item.Language == "en"), Is.EqualTo(2));
        Assert.That((await store.CupDevices(default)).Count(item => item.UserId == ana && item.Device.Language == "en"), Is.EqualTo(2));

        await store.Save(boris, Device(ana, 1), new(true, false, false), default);
        await store.Remove(ana, Device(ana, 1).Endpoint, default);
        Assert.That(await store.Choices(boris, Device(ana, 1).Endpoint, default), Is.EqualTo(new Api.Social.PushChoices(true, false, false)));
        Assert.That(await store.Reachable([ana, boris], Api.Social.PushKind.Messages, default), Is.EqualTo(new[] { ana }));
        Assert.That((await store.CupDevices(default)).Count(item => item.UserId == ana), Is.EqualTo(Api.Social.PushRules.MaxDevices - 1));
        await store.Forget(Device(ana, 1).Endpoint, default);
        Assert.That(await store.Export(boris, default), Is.Empty);

        var cup = $"test-{Guid.NewGuid():N}";
        Assert.That((await store.ClaimReminder(cup, default), await store.ClaimReminder(cup, default)), Is.EqualTo((true, false)));

        await Run("delete from auth.users where id = $1", ana);
        Assert.That(await store.Export(ana, default), Is.Empty);
    }

    [Test]
    public async Task LeavingCountsForTheLeaverAndSpoiledResultsDoNot()
    {
        var (leaver, winner, spoiled) = (await Account(), await Account(), await Account());
        var match = new MatchRecord(MatchRecord.Belote, HasBots: false,
        [
            new MatchSeat(0, leaver, "Ана", false, 0, 2) { Left = true }, new MatchSeat(1, winner, "Борис", false, 1, 1),
            new MatchSeat(2, spoiled, "Вики", false, 0, 2) { Counted = false }, new MatchSeat(3, null, "Гост", false, 1, 1)
        ], [90, 151]) { RuleSet = "ruse" };
        var store = new PostgresMatchStore(_database);
        for (var game = 0; game < LeaderboardRules.MinimumGames; game++) await store.Save(match, default);

        var (left, stayed) = (await store.Stats(leaver, 10, default), await store.Stats(spoiled, 10, default));
        var board = (await store.Totals(MatchRecord.Belote, default)).Select(player => player.UserId).ToArray();
        Assert.Multiple(() =>
        {
            Assert.That(left.Belote, Is.EqualTo(new MatchStats(LeaderboardRules.MinimumGames, 0)));
            Assert.That(left.Recent[0], Has.Property("Left").True.And.Property("Counted").True);
            Assert.That(left.BeloteRating!.Rating, Is.LessThan(RatingRules.Start));
            Assert.That(left.Recent[0].Players, Has.Count.EqualTo(4));
            Assert.That(stayed.Belote, Is.EqualTo(new MatchStats(0, 0)));
            Assert.That(stayed.Recent[0], Has.Property("Left").False.And.Property("Counted").False);
            Assert.That(stayed.BeloteRating, Is.Null);
            Assert.That(board, Has.Member(leaver).And.Member(winner).And.No.Member(spoiled));
        });
    }

    [Test]
    public async Task AchievementsAreEarnedOnceAndOldGamesAreCountedTheSameWay()
    {
        var (me, other, gone) = (await Account(), await Account(), Guid.NewGuid());
        MatchRecord Won(int place, int lowest) => new(MatchRecord.Belote, HasBots: false,
        [
            new MatchSeat(0, me, "Ана", false, 0, place), new MatchSeat(1, other, "Борис", false, 1, 3 - place),
            new MatchSeat(2, gone, "Вики", false, 0, place)
        ], [151, lowest]);
        var games = new PostgresMatchStore(_database);
        var store = new PostgresAchievementStore(_database);
        async Task<string[]> Play(int place, int lowest)
        {
            await games.Save(Won(place, lowest), default);
            var earned = await store.Record(Won(place, lowest), default);
            Assert.That(earned.Select(item => item.UserId), Has.No.Member(gone));
            return [.. earned.Where(item => item.UserId == me).Select(item => item.Id)];
        }

        Assert.That(await Play(1, 40), Is.EquivalentTo(new[] { "first-game", "first-win", "belote-rout" }));
        for (var win = 0; win < 3; win++) Assert.That(await Play(1, 90), Is.Empty);
        Assert.That(await Play(2, 90), Is.Empty);
        for (var win = 0; win < 4; win++) Assert.That(await Play(1, 90), Is.Empty, "the loss ended the streak");
        Assert.That(await Play(1, 90), Is.EqualTo(new[] { "streak" }));
        Assert.That(await Play(1, 90), Is.EqualTo(new[] { "belote-10" }));
        Assert.That(await Play(1, 90), Is.Empty);

        await new PostgresCupStore(_database).Winners("none", default);
        Assert.That(await store.RecordCup([(me, 1), (other, 2)], default), Has.Count.EqualTo(3));
        Assert.That(await store.RecordCup([(me, 1), (other, 2)], default), Is.Empty);

        // The migration's count of old games must give what playing them did, except what was never saved.
        var cup = $"test-{me:N}";
        await Run("insert into public.cups (id, game, starts_at, ends_at) values ($1, 'belote', $2, $2)", cup, Now);
        await Run("insert into public.cup_awards (cup_id, user_id, place) values ($1, $2, 1), ($1, $3, 2)", cup, me, other);
        static IEnumerable<(string, int, bool)> Saved(IEnumerable<AchievementView> views) =>
            views.Where(view => view.Id != "streak").Select(view => (view.Id, view.Progress, view.EarnedAt is not null));
        var played = (Me: Saved(await store.For(me, default)).ToArray(), Other: Saved(await store.For(other, default)).ToArray());
        await Run("delete from public.achievements where user_id = any($1)", new[] { me, other });
        await Run(DatabaseMigrator.Embedded().Single(migration => migration.Id == "015_achievements").Sql);
        Assert.Multiple(async () =>
        {
            Assert.That(Saved(await store.For(me, default)), Is.EqualTo(played.Me));
            Assert.That(Saved(await store.For(other, default)), Is.EqualTo(played.Other));
        });

        await Run("delete from auth.users where id = $1", other);
        Assert.That((await store.For(other, default)).Sum(view => view.Progress), Is.Zero);
    }

    [Test]
    public async Task NamesAreUniqueAndChangeOnceAMonth()
    {
        var (first, second, third) = (await Account(), await Account(), await Account());
        var profiles = new PostgresProfileStore(_database);
        var settings = new ProfileSettings { Avatar = "fox" };
        await profiles.Save(first, new Profile("Калоян", settings), default);
        await profiles.Save(second, new Profile("КАЛОЯН", settings), default);
        Assert.That((await profiles.GetOrCreate(first, default)).DisplayName, Is.EqualTo("Калоян"));
        Assert.That((await profiles.GetOrCreate(second, default)).DisplayName, Does.Match("^КАЛОЯН \\d+$"), "a taken automatic name gets a number");

        await profiles.Save(first, new Profile("Друго име", settings with { Avatar = "owl" }), default);
        Assert.That(await profiles.GetOrCreate(first, default), Is.EqualTo(new Profile("Калоян", settings with { Avatar = "owl" })), "saving settings never renames");

        Assert.That(await profiles.Rename(second, "калоян", Now, default), Is.EqualTo(new NameChange(NameResult.Taken, null)));
        Assert.That(await profiles.Rename(second, "Симеон", Now, default), Is.EqualTo(new NameChange(NameResult.Changed, Now.AddDays(30))));
        Assert.That(await profiles.Rename(second, "Борил", Now.AddDays(29), default), Is.EqualTo(new NameChange(NameResult.TooSoon, Now.AddDays(30))));
        Assert.That((await profiles.Rename(second, "Борил", Now.AddDays(30), default)).Result, Is.EqualTo(NameResult.Changed));

        // Two players after the same name at the same moment: one gets it.
        var both = await Task.WhenAll(profiles.Rename(first, "Асен", Now, default), profiles.Rename(third, "асен", Now, default));
        Assert.That(both.Select(change => change.Result), Is.EquivalentTo(new[] { NameResult.Changed, NameResult.Taken }));
        // The same player from two tabs: one change.
        var owner = both[0].Result == NameResult.Changed ? third : first;
        var tabs = await Task.WhenAll(profiles.Rename(owner, "Петър", Now, default), profiles.Rename(owner, "Павел", Now, default));
        Assert.That(tabs.Select(change => change.Result), Is.EquivalentTo(new[] { NameResult.Changed, NameResult.TooSoon }));
    }

    [Test]
    public async Task TheNameMigrationAdjustsOldNames()
    {
        await Run("drop index public.profiles_display_name");
        var old = new[] { "Ивайло", "ивайло", "Ивайло 2", "Александър Константинов", "Жо", " Йоана   Г " };
        var ids = new List<Guid>();
        foreach (var name in old)
        {
            ids.Add(await Account());
            await Run("insert into public.profiles (user_id, display_name, created_at) values ($1, $2, $3)", ids[^1], name, Now.AddMinutes(ids.Count).UtcDateTime);
        }
        await Run(DatabaseMigrator.Embedded().Single(migration => migration.Id == "020_names").Sql);
        var profiles = new PostgresProfileStore(_database);
        var names = new List<string>();
        foreach (var id in ids) names.Add((await profiles.GetOrCreate(id, default)).DisplayName);
        Assert.That(names, Is.EqualTo(new[] { "Ивайло", "ивайло 3", "Ивайло 2", "Александър Конст", "Жо 2", "Йоана Г" }));
        Assert.That((await profiles.Address(ids[1], default)).NameChangedAt, Is.Null, "the player can still change it");
    }

    [Test]
    public async Task APlayersPageHasItsOwnAddressAndVisibility()
    {
        var (me, friend, stranger) = (await Account(), await Account(), await Account());
        var profiles = new PostgresProfileStore(_database);
        var friends = new PostgresFriendStore(_database);
        var pages = new PlayerPages(profiles, friends, new BlockList(new PostgresBlockStore(_database)));

        var address = await profiles.Address(me, default);
        Assert.That(address, Is.EqualTo(await profiles.Address(me, default)), "it never changes");
        Assert.That(address.Visibility, Is.Null);
        Assert.That(address.PublicId, Is.Not.EqualTo((await profiles.Address(friend, default)).PublicId).And.Not.EqualTo(me));
        await profiles.Save(me, new Profile("Ана", new ProfileSettings { Avatar = "fox" }), default);
        Assert.That(await profiles.FindPublic(address.PublicId, default), Is.EqualTo(new FoundProfile(me, "Ана", "fox", null, null, null)));
        Assert.That(await profiles.PublicIds([me, Guid.NewGuid()], default), Is.EqualTo(new Dictionary<Guid, Guid> { [me] = address.PublicId }));

        Assert.That(await friends.Relation(me, friend, default), Is.EqualTo(FriendRelation.None));
        await friends.Request(friend, me, default);
        Assert.That(await friends.Relation(me, friend, default), Is.EqualTo(FriendRelation.Incoming));
        Assert.That(await friends.Relation(friend, me, default), Is.EqualTo(FriendRelation.Requested));
        await friends.Accept(me, friend, default);
        Assert.That(await friends.Relation(me, friend, default), Is.EqualTo(FriendRelation.Friends));

        await profiles.SetVisibility(me, ProfileRules.Friends, default);
        Assert.That(await pages.Find(friend, address.PublicId, default), Is.Not.Null);
        Assert.That(await pages.Find(stranger, address.PublicId, default), Is.Null);
        Assert.That((await profiles.GetOrCreate(me, default)).DisplayName, Is.EqualTo("Ана"), "the rest of the profile stays");
        var view = await PlayerEndpoints.View(friend, address.PublicId, pages, new PostgresMatchStore(_database),
            new PostgresAchievementStore(_database), new PostgresCupStore(_database), default);
        Assert.That(view!.Relation, Is.EqualTo("friends"));

        await Run("delete from auth.users where id = $1", me);
        Assert.That(await profiles.FindPublic(address.PublicId, default), Is.Null);
    }

    [Test]
    public async Task ADaysChallengeIsCompletedOnceAndItsStreakIsAwarded()
    {
        var (me, other, gone) = (await Account(), await Account(), Guid.NewGuid());
        var store = new PostgresChallengeStore(_database);
        var achievements = new PostgresAchievementStore(_database);
        var first = Enumerable.Range(0, ChallengeRules.All.Count).Select(day => new DateOnly(2030, 1, 1).AddDays(day))
            .Single(day => ChallengeRules.For(day).Id == "two-games");
        // A win in a game that satisfies whatever the day asks for.
        MatchRecord Game(DateOnly day) => new(ChallengeRules.For(day).Game ?? MatchRecord.Belote, HasBots: true,
        [
            new MatchSeat(0, me, "Ана", false, 0, 1) { Feats = new Dictionary<Feat, int> { [Feat.ClosedDeal] = 1 } },
            new MatchSeat(1, gone, "Вики", false, 1, 2), new MatchSeat(2, null, "Бот", true, 0, 3)
        ], [151, 90]);

        Assert.That(await store.Record(Game(first), first, default), Is.Empty);
        Assert.That(await store.For(me, first, default), Is.EqualTo(new ChallengeProgress(1, false, 0, 0)));
        Assert.That(await store.Record(Game(first), first, default), Is.EqualTo(new[] { new CompletedChallenge(me, "two-games", 1) }));
        Assert.That(await store.Record(Game(first), first, default), Is.Empty, "once a day");

        for (var day = 1; day < 7; day++)
        {
            CompletedChallenge? done = null;
            for (var game = 0; game < 2 && done is null; game++) done = (await store.Record(Game(first.AddDays(day)), first.AddDays(day), default)).SingleOrDefault();
            Assert.That(done?.Streak, Is.EqualTo(day + 1));
            var earned = await achievements.RecordStreak(me, done!.Streak, default);
            Assert.That(earned.Select(item => item.Id), Is.EqualTo(day == 6 ? new[] { "daily-7" } : []));
        }
        Assert.That(await achievements.RecordStreak(me, 7, default), Is.Empty);
        Assert.That(await store.For(me, first.AddDays(8), default), Is.EqualTo(new ChallengeProgress(0, false, 0, 7)));
        Assert.That(await store.History(me, default), Has.Count.EqualTo(7));
        Assert.That(await store.For(other, first, default), Is.EqualTo(new ChallengeProgress(0, false, 0, 0)));

        await Run("delete from auth.users where id = $1", me);
        Assert.That(await store.History(me, default), Is.Empty);
    }

    [Test]
    public async Task ACancelledSubscriptionKeepsItsPaidTimeAndPrizeDaysFollowIt()
    {
        var user = await Account();
        var store = new PostgresPremiumStore(_database);
        var (subscription, cup) = ($"sub_{user:N}", $"test-{user:N}");
        await Run("insert into public.cups (id, game, starts_at, ends_at) values ($1, 'belote', $2, $2)", cup, Now);
        await Run("insert into public.cup_awards (cup_id, user_id, place, prize_days, awarded_at) values ($1, $2, 2, 7, $3)", cup, user, Now.AddDays(10));

        SubscriptionEvent Event(int number, string status, DateTimeOffset at, DateTimeOffset? periodEnds, DateTimeOffset? ended) =>
            new($"evt_{number}_{user:N}", $"subscription.{status}", at, subscription, "ctm_1", status, user, "pri_month", periodEnds, null, Now, ended);

        Assert.That(await store.Apply(Event(1, "active", Now, Now.AddDays(30), null), default), Is.True);
        Assert.That((await store.Status(user, default)).Until, Is.EqualTo(Now.AddDays(37)));
        Assert.That(await store.Apply(Event(2, "canceled", Now.AddDays(30), null, Now.AddDays(30)), default), Is.True);
        Assert.That((await store.Status(user, default)).Until, Is.EqualTo(Now.AddDays(37)));

        // A later change to a cancelled subscription doesn't move the day it ended.
        await store.Apply(Event(3, "canceled", Now.AddDays(33), null, Now.AddDays(33)), default);
        Assert.That((await store.Status(user, default)).Until, Is.EqualTo(Now.AddDays(37)));
        Assert.That(await store.Apply(Event(3, "canceled", Now.AddDays(33), null, null), default), Is.False, "the same notification again");
    }
}
