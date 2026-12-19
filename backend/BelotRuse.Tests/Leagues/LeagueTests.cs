using BelotRuse.Api.Accounts;
using BelotRuse.Api.Billing;
using BelotRuse.Api.Cups;
using BelotRuse.Api.Leagues;
using BelotRuse.Api.Rooms;
using BelotRuse.Api.Santase;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Match;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using NUnit.Framework;
using System.Security.Claims;

namespace BelotRuse.Tests.Leagues;

public sealed class LeagueTests
{
    private sealed class Clock : TimeProvider
    {
        // Thursday 10 January 2030, 21:00 in Sofia (UTC+2).
        public DateTimeOffset Now = new(2030, 1, 10, 19, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class Recorder : IMatchRecorder
    {
        public void Record(MatchRecord match) { }
    }

    private Clock _clock = new();
    private readonly LeagueSeasons _seasons = new();
    private InMemoryLeagueStore _store = null!;
    private InMemoryPremiumStore _premium = null!;
    private InMemoryCupStore _cups = null!;

    [SetUp]
    public void Fresh()
    {
        _clock = new Clock();
        _store = new InMemoryLeagueStore(_clock);
        _premium = new InMemoryPremiumStore();
        _cups = new InMemoryCupStore();
    }

    private static ClaimsPrincipal As(Guid id) => new(new ClaimsIdentity([new Claim("sub", id.ToString())], "test"));

    private static int Status(IResult result) => ((IStatusCodeHttpResult)result).StatusCode ?? 200;

    private static T Value<T>(IResult result) => (T)((IValueHttpResult)result).Value!;

    private Guid Premium()
    {
        var id = Guid.NewGuid();
        _premium.AddPrize(id, new PrizeGrant(_clock.Now.AddDays(-1), 30));
        return id;
    }

    private async Task<League> NewLeague(Guid owner, string game = "belote") =>
        (await _store.Create(owner, "Петъчната компания", game, default));

    private RoomManager Belote()
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        return new RoomManager(deals, new BiddingService(deals), new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements), announcements, new DropCardsService(),
            new RuseScoringOptions(), _clock, new ActionTimingOptions { QuickMatchSeconds = 20 },
            new RoomLifecycleOptions { AbandonedMinutes = 1_000_000 }, new Recorder());
    }

    // ---- Seasons ----

    [Test]
    public async Task ASeasonIsACalendarMonthInSofiaTime()
    {
        var league = await NewLeague(Guid.NewGuid());
        // 31 January 23:30 in Sofia is still January; half an hour later it is February.
        var lastNight = _seasons.Current(league, new DateTimeOffset(2030, 1, 31, 21, 30, 0, TimeSpan.Zero));
        var nextMorning = _seasons.Current(league, new DateTimeOffset(2030, 1, 31, 22, 30, 0, TimeSpan.Zero));
        Assert.Multiple(() =>
        {
            Assert.That(lastNight.Id, Is.EqualTo($"league-{league.Code}-2030-01"));
            Assert.That(lastNight.StartsAt, Is.EqualTo(new DateTimeOffset(2029, 12, 31, 22, 0, 0, TimeSpan.Zero)));
            Assert.That(lastNight.EndsAt, Is.EqualTo(new DateTimeOffset(2030, 1, 31, 22, 0, 0, TimeSpan.Zero)));
            Assert.That(nextMorning.Id, Is.EqualTo($"league-{league.Code}-2030-02"));
            Assert.That(_seasons.Previous(league, _clock.Now).Id, Is.EqualTo($"league-{league.Code}-2029-12"));
            Assert.That(lastNight.MinPeople, Is.EqualTo(2));
            Assert.That(LeagueSeasons.CodeOf(lastNight.Id), Is.EqualTo(league.Code));
            Assert.That(LeagueSeasons.CodeOf("belote-2030-01-06"), Is.Null);
            Assert.That(LeagueSeasons.CodeOf(null), Is.Null);
        });
    }

    // ---- Quick match ----

    [Test]
    public async Task ALoneBeloteMemberNeverGetsAnAllBotTableAndDoesNotHoldUpOthers()
    {
        var rooms = Belote();
        var season = _seasons.Current(await NewLeague(Guid.NewGuid()), _clock.Now);
        rooms.FindCupMatch("m1", "Ана", Guid.NewGuid(), season);
        rooms.FindMatch("q1", "Боян");
        _clock.Now = _clock.Now.AddMinutes(5);
        var found = rooms.ProcessQuickMatches().Single();
        Assert.Multiple(() =>
        {
            Assert.That(found.Sessions.Keys, Is.EquivalentTo(new[] { "q1" }), "the ordinary player behind gets bots");
            Assert.That(rooms.ProcessQuickMatches(), Is.Empty, "the member keeps waiting for a second member");
        });
    }

    [Test]
    public async Task TwoBeloteMembersGetBotsAfterTheWaitAndSitOnOpposingTeams()
    {
        var rooms = Belote();
        var season = _seasons.Current(await NewLeague(Guid.NewGuid()), _clock.Now);
        rooms.FindCupMatch("m1", "Ана", Guid.NewGuid(), season);
        rooms.FindCupMatch("m2", "Вера", Guid.NewGuid(), season);
        Assert.That(rooms.ProcessQuickMatches(), Is.Empty, "short-handed tables wait like any quick match");

        _clock.Now = _clock.Now.AddSeconds(20);
        var found = rooms.ProcessQuickMatches().Single();
        var room = found.Sessions["m1"].Room;
        var seats = room.Players.Where(player => !player.IsBot).Select(player => Enum.Parse<PlayerSeat>(player.Seat)).ToArray();
        static int Team(PlayerSeat seat) => seat is PlayerSeat.North or PlayerSeat.South ? 0 : 1;
        Assert.Multiple(() =>
        {
            Assert.That(found.Sessions.Keys, Is.EquivalentTo(new[] { "m1", "m2" }));
            Assert.That(room.CupId, Is.EqualTo(season.Id));
            Assert.That(room.Players.Count(player => player.IsBot), Is.EqualTo(2));
            Assert.That(Team(seats[0]), Is.Not.EqualTo(Team(seats[1])), "members are opponents, not partners against bots");
        });
    }

    [Test]
    public async Task SantaseMembersArePairedOnlyWithEachOtherAndNeverWithABot()
    {
        var rooms = new SantaseRooms(_clock, new RoomLifecycleOptions(), new ActionTimingOptions { QuickMatchSeconds = 20 }, new Recorder());
        var season = _seasons.Current(await NewLeague(Guid.NewGuid(), "santase"), _clock.Now);
        var other = _seasons.Current(await NewLeague(Guid.NewGuid(), "santase"), _clock.Now);
        rooms.FindCupMatch("m1", "Ана", Guid.NewGuid(), season);
        rooms.FindCupMatch("o1", "Боян", Guid.NewGuid(), other);
        _clock.Now = _clock.Now.AddMinutes(5);
        Assert.That(rooms.ProcessQuickMatches(), Is.Empty, "two leagues don't mix and no one gets a bot");

        rooms.FindCupMatch("m2", "Вера", Guid.NewGuid(), season);
        var found = rooms.ProcessQuickMatches().Single();
        Assert.Multiple(() =>
        {
            Assert.That(found.Sessions.Keys, Is.EquivalentTo(new[] { "m1", "m2" }));
            Assert.That(rooms.Sync("m1").CupId, Is.EqualTo(season.Id));
        });
    }

    // ---- Who may play ----

    private IServiceProvider Services() => new ServiceCollection()
        .AddSingleton<ILeagueStore>(_store).AddSingleton<IPremiumStore>(_premium)
        .AddSingleton<TimeProvider>(_clock).AddSingleton(_seasons).BuildServiceProvider();

    [Test]
    public async Task OnlyMembersOfAnActiveLeagueForThisGameMayQueue()
    {
        var owner = Premium();
        var league = await NewLeague(owner);
        var member = Guid.NewGuid();
        await _store.Join(league, member, default);
        var services = Services();

        var ok = await LeaguePlay.Season(services, league.Code.ToLowerInvariant(), "belote", member, default);
        var outsider = await LeaguePlay.Season(services, league.Code, "belote", Guid.NewGuid(), default);
        var wrongGame = await LeaguePlay.Season(services, league.Code, "santase", member, default);
        var missing = await LeaguePlay.Season(services, "ZZZZZZZZ", "belote", member, default);
        _clock.Now = _clock.Now.AddDays(40);
        var paused = await LeaguePlay.Season(services, league.Code, "belote", member, default);
        Assert.Multiple(() =>
        {
            Assert.That(ok.Season?.Id, Is.EqualTo($"league-{league.Code}-2030-01"));
            Assert.That(outsider.Error, Is.EqualTo(LeaguePlay.NotMember));
            Assert.That(wrongGame.Error, Is.EqualTo(LeaguePlay.WrongGame));
            Assert.That(missing.Error, Is.EqualTo(LeaguePlay.NotFound));
            Assert.That(paused.Error, Is.EqualTo(LeaguePlay.Paused), "the owner's premium ran out");
        });
    }

    // ---- Endpoints ----

    [Test]
    public async Task CreatingNeedsPremiumACleanNameAKnownGameAndAtMostThreeLeagues()
    {
        var free = Guid.NewGuid();
        var owner = Premium();
        var body = new CreateLeagueBody("Петъчната компания", "belote");
        Assert.Multiple(async () =>
        {
            Assert.That(Status(await LeagueEndpoints.Create(body, As(free), _store, _premium, _clock.Now, default)), Is.EqualTo(403));
            Assert.That(Status(await LeagueEndpoints.Create(body with { Name = "x" }, As(owner), _store, _premium, _clock.Now, default)), Is.EqualTo(400));
            Assert.That(Status(await LeagueEndpoints.Create(body with { Name = "pi4ka" }, As(owner), _store, _premium, _clock.Now, default)), Is.EqualTo(400));
            Assert.That(Status(await LeagueEndpoints.Create(body with { Game = "poker" }, As(owner), _store, _premium, _clock.Now, default)), Is.EqualTo(400));
        });
        for (var index = 0; index < LeagueRules.MaxOwned; index++)
            Assert.That(Status(await LeagueEndpoints.Create(body, As(owner), _store, _premium, _clock.Now, default)), Is.EqualTo(200));
        Assert.That(Status(await LeagueEndpoints.Create(body, As(owner), _store, _premium, _clock.Now, default)), Is.EqualTo(409));
        var list = Value<LeaguesView>(await LeagueEndpoints.List(As(owner), _store, _cups, _premium, _seasons, _clock.Now, default));
        Assert.Multiple(() =>
        {
            Assert.That(list.Leagues, Has.Count.EqualTo(3));
            Assert.That(list.Leagues.All(league => league.IsOwner && league.Active), Is.True);
            Assert.That(list.CanCreate, Is.False);
        });
    }

    [Test]
    public async Task AnInviteShowsOnlyTheNameUntilYouJoinThenTheTableAndMembers()
    {
        var owner = Premium();
        var league = await NewLeague(owner);
        _store.Names[owner] = "Домакин";
        var guest = Guid.NewGuid();
        var season = _seasons.Current(league, _clock.Now);
        await _cups.Record(season, new MatchRecord(MatchRecord.Belote, false,
            [new MatchSeat(0, owner, "Домакин", false, 0, 1), new MatchSeat(1, Guid.NewGuid(), "Друг", false, 1, 2)], [151, 90]) { Cup = season }, default);

        var before = Value<LeagueView>(await LeagueEndpoints.Get(league.Code, As(guest), _store, _cups, _premium, _seasons, _clock.Now, default));
        Assert.That(Value<LeagueJoinView>(await LeagueEndpoints.Join(league.Code, As(guest), _store, default)).Result, Is.EqualTo("joined"));
        Assert.That(Value<LeagueJoinView>(await LeagueEndpoints.Join(league.Code, As(guest), _store, default)).Result, Is.EqualTo("alreadyMember"));
        var after = Value<LeagueView>(await LeagueEndpoints.Get(league.Code, As(guest), _store, _cups, _premium, _seasons, _clock.Now, default));
        var ownerView = Value<LeagueView>(await LeagueEndpoints.Get(league.Code, As(owner), _store, _cups, _premium, _seasons, _clock.Now, default));
        Assert.Multiple(() =>
        {
            Assert.That(before.IsMember, Is.False);
            Assert.That(before.OwnerName, Is.EqualTo("Домакин"));
            Assert.That(before.Members, Is.Empty);
            Assert.That(before.Season, Is.Null);
            Assert.That(after.Members, Has.Count.EqualTo(2));
            Assert.That(after.Members.All(member => member.Id is null), Is.True, "only the owner gets ids");
            Assert.That(after.Season!.Standings.First().Name, Is.EqualTo("Домакин"));
            Assert.That(ownerView.Members.Single(member => !member.IsOwner).Id, Is.EqualTo(guest));
            Assert.That(ownerView.Members.Single(member => member.IsOwner).Id, Is.Null);
            Assert.That(ownerView.Season!.Standings.First().IsYou, Is.True);
        });
    }

    [Test]
    public async Task JoiningStopsAtTheMemberAndLeagueLimits()
    {
        var league = await NewLeague(Premium());
        for (var index = 1; index < LeagueRules.MaxMembers; index++) await _store.Join(league, Guid.NewGuid(), default);
        Assert.That(Value<LeagueJoinView>(await LeagueEndpoints.Join(league.Code, As(Guid.NewGuid()), _store, default)).Result, Is.EqualTo("full"));

        var busy = Guid.NewGuid();
        for (var index = 0; index < LeagueRules.MaxJoined; index++) await _store.Join(await NewLeague(Guid.NewGuid()), busy, default);
        var result = await LeagueEndpoints.Join((await NewLeague(Guid.NewGuid())).Code, As(busy), _store, default);
        Assert.Multiple(() =>
        {
            Assert.That(Status(result), Is.EqualTo(409));
            Assert.That(Value<LeagueJoinView>(result).Result, Is.EqualTo("tooMany"));
        });
    }

    [Test]
    public async Task MembersMayLeaveTheOwnerMayRemoveAndOnlyTheOwnerDeletes()
    {
        var owner = Premium();
        var league = await NewLeague(owner);
        var (a, b) = (Guid.NewGuid(), Guid.NewGuid());
        await _store.Join(league, a, default);
        await _store.Join(league, b, default);
        Assert.Multiple(async () =>
        {
            Assert.That(Status(await LeagueEndpoints.Remove(league.Code, b, As(a), _store, default)), Is.EqualTo(403), "a member can't remove another");
            Assert.That(Status(await LeagueEndpoints.Remove(league.Code, owner, As(owner), _store, default)), Is.EqualTo(403), "the owner deletes instead");
            Assert.That(Status(await LeagueEndpoints.Remove(league.Code, a, As(a), _store, default)), Is.EqualTo(204), "leaving");
            Assert.That(Status(await LeagueEndpoints.Remove(league.Code, b, As(owner), _store, default)), Is.EqualTo(204), "removing");
            Assert.That(Status(await LeagueEndpoints.Delete(league.Code, As(a), _store, default)), Is.EqualTo(403));
            Assert.That(Status(await LeagueEndpoints.Delete(league.Code, As(owner), _store, default)), Is.EqualTo(204));
            Assert.That(await _store.Find(league.Code, default), Is.Null);
        });
    }

    [Test]
    public async Task ALeaguePausesWhenItsOwnerLosesPremium()
    {
        var owner = Premium();
        var league = await NewLeague(owner);
        var member = Guid.NewGuid();
        await _store.Join(league, member, default);
        var later = _clock.Now.AddDays(40);
        var list = Value<LeaguesView>(await LeagueEndpoints.List(As(member), _store, _cups, _premium, _seasons, later, default));
        Assert.Multiple(() =>
        {
            Assert.That(list.Leagues.Single().Active, Is.False);
            Assert.That(list.Premium, Is.False);
            Assert.That(list.CanCreate, Is.False);
        });
    }

    [Test]
    public void TheMigrationCreatesLeagueTablesWithCascadesAndRowSecurity()
    {
        var sql = DatabaseMigrator.Embedded().Single(migration => migration.Id == "011_leagues").Sql;
        Assert.Multiple(() =>
        {
            foreach (var table in new[] { "leagues", "league_members" })
            {
                Assert.That(sql, Does.Contain($"create table if not exists public.{table}"));
                Assert.That(sql, Does.Contain($"alter table public.{table} enable row level security"));
            }
            Assert.That(sql.Split("references auth.users (id) on delete cascade").Length - 1, Is.EqualTo(2));
            Assert.That(sql, Does.Contain("references public.leagues (id) on delete cascade"));
        });
    }
}
