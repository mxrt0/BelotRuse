using System.Security.Claims;
using BelotRuse.Api.Accounts;
using BelotRuse.Api.Cups;
using BelotRuse.Api.Poker;
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using Microsoft.AspNetCore.Http.HttpResults;
using NUnit.Framework;

namespace BelotRuse.Tests.Accounts;

public sealed class MatchTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class Recorder : IMatchRecorder
    {
        public List<MatchRecord> Matches { get; } = [];
        public void Record(MatchRecord match) => Matches.Add(match);
    }

    private static RoomManager Belote(Clock clock, Recorder recorder)
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        return new RoomManager(deals, new BiddingService(deals), new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements), announcements, new DropCardsService(),
            new RuseScoringOptions(), clock, new ActionTimingOptions(), new RoomLifecycleOptions { AbandonedMinutes = 1_000_000 }, recorder);
    }

    // Every turn times out or is a bot's, so the timer alone plays the match to the end.
    private static void PlayOut(RoomManager rooms, Clock clock, Recorder recorder)
    {
        for (var step = 0; step < 50_000 && recorder.Matches.Count == 0; step++)
        {
            clock.Now = clock.Now.AddSeconds(31);
            rooms.ProcessExpiredActions();
        }
        Assert.That(recorder.Matches, Has.Count.EqualTo(1), "The match never finished.");
    }

    [Test]
    public void AFinishedBeloteMatchIsRecordedOnceWithTheWinningTeamFirst()
    {
        var clock = new Clock();
        var recorder = new Recorder();
        var rooms = Belote(clock, recorder);
        var me = Guid.NewGuid();
        rooms.CreateRoom("host", "Host");
        rooms.SetAccount("host", new PlayerAccount(me, null));
        rooms.FillWithBots("host");
        rooms.StartGame("host");

        PlayOut(rooms, clock, recorder);
        clock.Now = clock.Now.AddMinutes(5);
        rooms.ProcessExpiredActions();

        var match = recorder.Matches.Single();
        var winners = rooms.GetMatchScore("host").MatchWinner == "NorthSouth" ? 0 : 1;
        Assert.Multiple(() =>
        {
            Assert.That(recorder.Matches, Has.Count.EqualTo(1));
            Assert.That(match.Game, Is.EqualTo(MatchRecord.Belote));
            Assert.That(match.HasBots, Is.True);
            Assert.That(match.Seats, Has.Count.EqualTo(4));
            Assert.That(match.Seats.Single(seat => seat.Name == "Host").UserId, Is.EqualTo(me));
            Assert.That(match.Seats.Where(seat => seat.IsBot).Select(seat => seat.UserId), Is.All.Null);
            Assert.That(match.Seats.Where(seat => seat.Team == winners).Select(seat => seat.Place), Is.All.EqualTo(1));
            Assert.That(match.Seats.Where(seat => seat.Team != winners).Select(seat => seat.Place), Is.All.EqualTo(2));
            Assert.That(match.Scores!.Max(), Is.GreaterThanOrEqualTo(151));
        });
    }

    private static readonly string[] People = ["a", "b", "c", "d"];

    /// <summary>A started match of four signed-in people; each account id by connection.</summary>
    private static (RoomManager Rooms, string Code, Dictionary<string, Guid> Ids) FourPeople(Clock clock, Recorder recorder)
    {
        var rooms = Belote(clock, recorder);
        var code = rooms.CreateRoom("a", "Player A").Code;
        foreach (var name in People[1..]) rooms.JoinRoom(name, code, $"Player {name}");
        var ids = People.ToDictionary(name => name, _ => Guid.NewGuid());
        foreach (var name in People) rooms.SetAccount(name, new PlayerAccount(ids[name], null));
        rooms.StartGame("a");
        return (rooms, code, ids);
    }

    [Test]
    public void AMatchOfPeopleCountsForAllOfThemEvenWhenSomeDropOff()
    {
        var (clock, recorder) = (new Clock(), new Recorder());
        var (rooms, _, _) = FourPeople(clock, recorder);
        // The server plays for those who drop off, and the host's turns time out, so the timer finishes the match.
        foreach (var name in People[1..]) rooms.Disconnect(name);
        PlayOut(rooms, clock, recorder);
        var match = recorder.Matches.Single();
        Assert.That(match.HasBots, Is.False);
        Assert.That(match.Seats.Select(match.CountsFor), Is.All.True);
        Assert.That(match.Seats.Select(seat => seat.Left), Is.All.False);
    }

    // Which side wins is down to the cards, so several matches cover a leaver on the winning and on the losing team.
    [Test]
    public void WhoeverLeavesLosesAndTheOthersKeepOnlyAWin([Values(1, 2)] int leavers)
    {
        var (leaverTeamWon, leaverTeamLost) = (false, false);
        for (var game = 0; game < 60 && !(leaverTeamWon && leaverTeamLost); game++)
        {
            var (clock, recorder) = (new Clock(), new Recorder());
            var (rooms, _, ids) = FourPeople(clock, recorder);
            Assert.That(rooms.SyncRoom("d").LeavingIsALoss, Is.True);
            var gone = People[^leavers..];
            foreach (var name in gone) rooms.LeaveRoom(name);
            foreach (var name in People[1..^leavers]) rooms.Disconnect(name);
            PlayOut(rooms, clock, recorder);

            var match = recorder.Matches.Single();
            var winners = match.Scores![0] > match.Scores[1] ? 0 : 1;
            var changes = RatingRules.Changes(match, new Dictionary<Guid, PlayerRating>());
            Assert.That(match.Seats, Has.Count.EqualTo(4));
            foreach (var name in People)
            {
                var seat = match.Seats.Single(seat => seat.UserId == ids[name]);
                var left = gone.Contains(name);
                var won = seat.Team == winners;
                if (left && won) leaverTeamWon = true;
                if (left && !won) leaverTeamLost = true;
                Assert.Multiple(() =>
                {
                    Assert.That(seat.IsBot, Is.False);
                    Assert.That(seat.Left, Is.EqualTo(left));
                    Assert.That(seat.Place, Is.EqualTo(won && !left ? 1 : 2));
                    Assert.That(match.CountsFor(seat), Is.EqualTo(left || won));
                    Assert.That(changes.GetValueOrDefault(ids[name]), left ? Is.Negative : won ? Is.Positive : Is.Zero);
                });
            }
        }
        Assert.That((leaverTeamWon, leaverTeamLost), Is.EqualTo((true, true)));
    }

    [Test]
    public void WhenEveryoneLeavesEachOfThemLosesOnce()
    {
        var (clock, recorder) = (new Clock(), new Recorder());
        var (rooms, _, ids) = FourPeople(clock, recorder);
        foreach (var name in People) rooms.LeaveRoom(name);
        var match = recorder.Matches.Single();
        Assert.That(match.Seats.Select(seat => seat.UserId), Is.EquivalentTo(ids.Values.Cast<Guid?>()));
        Assert.That(match.Seats.All(seat => seat.Left && seat.Place == 2 && match.CountsFor(seat)), Is.True);
        Assert.That(RatingRules.Changes(match, new Dictionary<Guid, PlayerRating>()).Values, Is.All.Negative);
    }

    [Test]
    public void AnAbandonedMatchIsALossOnlyForThoseWhoLeft()
    {
        var clock = new Clock();
        var recorder = new Recorder();
        var deals = new DealService();
        var announcements = new AnnouncementService();
        var rooms = new RoomManager(deals, new BiddingService(deals), new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements), announcements, new DropCardsService(),
            new RuseScoringOptions(), clock, new ActionTimingOptions(), new RoomLifecycleOptions { AbandonedMinutes = 5 }, recorder);
        var code = rooms.CreateRoom("a", "Player A").Code;
        foreach (var name in People[1..]) rooms.JoinRoom(name, code, $"Player {name}");
        var leaver = Guid.NewGuid();
        foreach (var name in People) rooms.SetAccount(name, new PlayerAccount(name == "d" ? leaver : Guid.NewGuid(), null));
        rooms.StartGame("a");
        rooms.LeaveRoom("d");
        foreach (var name in People[..3]) rooms.Disconnect(name);
        clock.Now = clock.Now.AddMinutes(6);
        rooms.ProcessExpiredActions();

        var match = recorder.Matches.Single();
        Assert.That(match.Seats, Has.Count.EqualTo(4));
        Assert.That(match.Seats.Single(seat => seat.UserId is not null), Has.Property("UserId").EqualTo(leaver).And.Property("Left").True);
    }

    [Test]
    public void TakingOverALeaversSeatChangesNothingForEither()
    {
        var (clock, recorder) = (new Clock(), new Recorder());
        var (rooms, code, ids) = FourPeople(clock, recorder);
        rooms.LeaveRoom("d");
        rooms.JoinRoom("e", code, "Player E");
        var newcomer = Guid.NewGuid();
        rooms.SetAccount("e", new PlayerAccount(newcomer, null));
        Assert.That(rooms.SyncRoom("e").LeavingIsALoss, Is.False);
        foreach (var name in new[] { "b", "c", "e" }) rooms.Disconnect(name);
        PlayOut(rooms, clock, recorder);
        var match = recorder.Matches.Single();
        Assert.That(match.Seats.Select(seat => seat.UserId), Is.EquivalentTo(ids.Values.Cast<Guid?>()));
        Assert.That(match.Seats.Single(seat => seat.UserId == ids["d"]).Left, Is.True);
    }

    [Test]
    public void LeavingAFinishedMatchOrAGameWithBotsIsFree()
    {
        var (clock, recorder) = (new Clock(), new Recorder());
        var (rooms, _, _) = FourPeople(clock, recorder);
        foreach (var name in People[1..]) rooms.Disconnect(name);
        PlayOut(rooms, clock, recorder);
        Assert.That(rooms.SyncRoom("a").LeavingIsALoss, Is.False);
        rooms.LeaveRoom("a");
        Assert.That(recorder.Matches, Has.Count.EqualTo(1));

        rooms.CreateRoom("solo", "Solo");
        rooms.SetAccount("solo", new PlayerAccount(Guid.NewGuid(), null));
        rooms.FillWithBots("solo");
        rooms.StartGame("solo");
        Assert.That(rooms.SyncRoom("solo").LeavingIsALoss, Is.False);
        rooms.LeaveRoom("solo");
        Assert.That(recorder.Matches, Has.Count.EqualTo(1));
    }

    [Test]
    public async Task LeavingCountsInStatsCupsAndStreaksButEarnsNothing()
    {
        var (leaver, winner, spoiled) = (Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
        MatchRecord Match(bool left) => new(MatchRecord.Belote, HasBots: false,
        [
            new MatchSeat(0, leaver, "Ана", false, 0, left ? 2 : 1) { Left = left },
            new MatchSeat(1, winner, "Борис", false, 1, left ? 1 : 2),
            new MatchSeat(2, spoiled, "Вики", false, 0, left ? 2 : 1) { Counted = !left },
            new MatchSeat(3, null, "Гост", false, 1, left ? 1 : 2)
        ], left ? [90, 151] : [151, 90]);
        var store = new InMemoryMatchStore();
        var cups = new InMemoryCupStore();
        var achievements = new InMemoryAchievementStore(TimeProvider.System);
        var cup = new CupWindow("test", "belote", DateTimeOffset.UtcNow, DateTimeOffset.UtcNow.AddHours(1));
        foreach (var match in new[] { Match(false), Match(true), Match(false) })
        {
            await store.Save(match, default);
            await cups.Record(cup, match, default);
            await achievements.Record(match, default);
        }
        async Task<int> Progress(Guid user, string id) => (await achievements.For(user, default)).Single(item => item.Id == id).Progress;
        var mine = await store.Stats(leaver, 10, default);
        var theirs = await store.Stats(spoiled, 10, default);
        Assert.Multiple(async () =>
        {
            Assert.That(mine.Belote, Is.EqualTo(new MatchStats(3, 2)));
            Assert.That(mine.Recent[1], Has.Property("Left").True.And.Property("Counted").True);
            Assert.That(theirs.Belote, Is.EqualTo(new MatchStats(2, 2)));
            Assert.That(theirs.Recent[1], Has.Property("Left").False.And.Property("Counted").False);
            Assert.That((await cups.Standing(cup.Id, leaver, default))!.Points, Is.EqualTo(2 * CupScoring.Win), "the streak ended");
            Assert.That((await cups.Standing(cup.Id, spoiled, default))!.Points, Is.EqualTo(CupScoring.Win + CupScoring.StreakWin));
            Assert.That(await Progress(leaver, "streak"), Is.EqualTo(1));
            Assert.That(await Progress(leaver, "regular"), Is.EqualTo(2));
            Assert.That(await Progress(spoiled, "streak"), Is.EqualTo(2));
        });
    }

    [Test]
    public void APokerTournamentRecordsEveryFinishingPlaceOnce()
    {
        var clock = new Clock();
        var recorder = new Recorder();
        var rooms = new PokerRooms(clock, new RoomLifecycleOptions(), recorder);
        var me = Guid.NewGuid();
        rooms.Create("host", "Host");
        rooms.SetAccount("host", new PlayerAccount(me, null));
        rooms.FillWithBots("host");
        rooms.Start("host");

        for (var step = 0; step < 50_000 && rooms.Sync("host").Phase != "Complete"; step++)
        {
            clock.Now = clock.Now.AddSeconds(31);
            rooms.Tick();
        }
        rooms.Disconnect("host", leave: true);

        var match = recorder.Matches.Single();
        Assert.Multiple(() =>
        {
            Assert.That(match.Game, Is.EqualTo(MatchRecord.Poker));
            Assert.That(match.HasBots, Is.True);
            Assert.That(match.Seats, Has.Count.EqualTo(6));
            Assert.That(match.Seats.Count(seat => seat.Place == 1), Is.EqualTo(1));
            Assert.That(match.Seats.Select(seat => seat.Place), Is.All.InRange(1, 6));
            Assert.That(match.Seats.Single(seat => seat.Name == "Host").UserId, Is.EqualTo(me));
        });
    }

    [Test]
    public void OneAccountInTwoSeatsCountsOnce()
    {
        var me = Guid.NewGuid();
        var seats = MatchRecord.Distinct([
            new MatchSeat(0, me, "A", false, 0, 1), new MatchSeat(1, me, "B", false, 1, 2), new MatchSeat(2, null, "C", false, 0, 1)]);
        Assert.That(seats.Select(seat => seat.UserId), Is.EqualTo(new Guid?[] { me, null, null }));
        Assert.That(new MatchRecord(MatchRecord.Belote, false, [new MatchSeat(0, null, "Guest", false, 0, 1)]).HasAccounts, Is.False);
    }

    [Test]
    public async Task StatsCountOnlyGamesWithoutBotsButHistoryShowsThemAll()
    {
        var me = Guid.NewGuid();
        var store = new InMemoryMatchStore();
        MatchRecord Belote(bool bots, int place) => new(MatchRecord.Belote, bots,
            [new MatchSeat(0, me, "Me", false, 0, place), new MatchSeat(1, null, bots ? "Бот" : "Guest", bots, 1, 3 - place)], [151, 80]);
        await store.Save(Belote(false, 1), CancellationToken.None);
        await store.Save(Belote(false, 2), CancellationToken.None);
        await store.Save(Belote(true, 1), CancellationToken.None);
        await store.Save(new MatchRecord(MatchRecord.Poker, false,
            [new MatchSeat(3, me, "Me", false, null, 1), new MatchSeat(0, null, "Guest", false, null, 2)]), CancellationToken.None);

        var user = new ClaimsPrincipal(new ClaimsIdentity([new Claim("sub", me.ToString())], "test"));
        var stats = ((Ok<StatsView>)(await AccountEndpoints.Stats(user, store, CancellationToken.None)).Result).Value!;
        Assert.Multiple(() =>
        {
            Assert.That(stats.Belote, Is.EqualTo(new MatchStats(2, 1)));
            Assert.That(stats.Poker, Is.EqualTo(new MatchStats(1, 1)));
            Assert.That(stats.Recent.Select(match => match.Game), Is.EqualTo(new[] { "poker", "belote", "belote", "belote" }));
            Assert.That(stats.Recent[1].HasBots, Is.True);
            Assert.That(stats.Recent[0].Players.Single(player => player.IsYou).Name, Is.EqualTo("Me"));
        });

        var anonymous = await AccountEndpoints.Stats(new ClaimsPrincipal(new ClaimsIdentity()), store, CancellationToken.None);
        Assert.That(anonymous.Result, Is.TypeOf<UnauthorizedHttpResult>());
    }

    [Test]
    public void SnapshotsNeverCarryTheAccountId()
    {
        var properties = new[] { typeof(RoomPlayerInfo), typeof(PokerPlayerView) }.SelectMany(type => type.GetProperties());
        Assert.That(properties.Select(property => property.Name), Has.None.EqualTo("UserId"));
    }
}
