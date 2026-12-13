using System.Security.Claims;
using BelotRuse.Api.Accounts;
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

    [TestCase(false, ExpectedResult = false)]
    [TestCase(true, ExpectedResult = true)]
    public bool OnlyAMatchOfPeopleFromStartToEndIsABotFreeGame(bool someoneLeaves)
    {
        var clock = new Clock();
        var recorder = new Recorder();
        var rooms = Belote(clock, recorder);
        var code = rooms.CreateRoom("a", "A").Code;
        foreach (var name in new[] { "b", "c", "d" }) rooms.JoinRoom(name, code, name.ToUpperInvariant());
        rooms.SetAccount("b", new PlayerAccount(Guid.NewGuid(), null));
        rooms.StartGame("a");
        if (someoneLeaves) rooms.LeaveRoom("d");
        // The server plays for those who drop off, and the host's turns time out, so the timer finishes the match.
        foreach (var name in new[] { "b", "c", "d" }) rooms.Disconnect(name);

        PlayOut(rooms, clock, recorder);
        Assert.That(recorder.Matches.Single().HasAccounts, Is.True);
        return recorder.Matches.Single().HasBots;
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
