using System.Security.Claims;
using System.Text.Json;
using BelotRuse.Api.Accounts;
using BelotRuse.Api.Rooms;
using BelotRuse.Api.Santase;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using Microsoft.AspNetCore.Http.HttpResults;
using NUnit.Framework;

namespace BelotRuse.Tests.Social;

public sealed class BlockTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private static readonly CancellationToken None = CancellationToken.None;
    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);
    private readonly Clock _clock = new();
    private readonly Guid _ana = Guid.NewGuid(), _boris = Guid.NewGuid(), _vera = Guid.NewGuid();

    private static ClaimsPrincipal SignedIn(Guid id) => new(new ClaimsIdentity([new Claim("sub", id.ToString())], "test"));

    private RoomManager Rooms(BlockList blocks)
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        return new RoomManager(deals, new BiddingService(deals), new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements), announcements, new DropCardsService(),
            new RuseScoringOptions(), _clock, new ActionTimingOptions { QuickMatchSeconds = 20 }, new RoomLifecycleOptions(), blocks: blocks);
    }

    private SantaseRooms Santase(BlockList blocks) =>
        new(_clock, new RoomLifecycleOptions(), new ActionTimingOptions { QuickMatchSeconds = 20 }, blocks: blocks);

    private async Task<BlockList> AnaBlockedBoris()
    {
        var blocks = new BlockList(new InMemoryBlockStore());
        foreach (var id in new[] { _ana, _boris, _vera }) await blocks.Load(id);
        Assert.That(await blocks.Block(_ana, _boris), Is.True);
        return blocks;
    }

    [Test]
    public async Task ABlockKeepsBothPlayersApartButMutesOnlyForTheBlocker()
    {
        var blocks = await AnaBlockedBoris();
        Assert.Multiple(() =>
        {
            Assert.That(blocks.Apart(_ana, _boris), Is.True);
            Assert.That(blocks.Apart(_boris, _ana), Is.True, "the blocked player is kept away too");
            Assert.That(blocks.Apart(_ana, _vera), Is.False);
            Assert.That(blocks.Apart(_ana, null), Is.False, "guests are never blocked");
            Assert.That(blocks.HasBlocked(_ana, _boris), Is.True);
            Assert.That(blocks.HasBlocked(_boris, _ana), Is.False);
        });

        Assert.That(await blocks.Unblock(_ana, _boris), Is.True);
        Assert.That(blocks.Apart(_boris, _ana), Is.False);
    }

    [Test]
    public async Task ABlockLoadedLaterIsSeenFromEitherSide()
    {
        var store = new InMemoryBlockStore();
        await store.Block(_ana, _boris, None);
        var blocks = new BlockList(store);
        await blocks.Load(_boris);
        Assert.That(blocks.Apart(_ana, _boris), Is.True, "Boris's own sets know Ana blocked him");
    }

    [Test]
    public void QuickGroupsSkipAnyoneWhoClashesWithThoseAlreadyPicked()
    {
        var queue = new[] { 1, 2, 3, 4, 5 };
        var picked = QuickGroups.Pick(queue, 4, (a, b) => (a, b) is (1, 2) or (2, 1));
        Assert.That(picked.Select(index => queue[index]), Is.EqualTo(new[] { 1, 3, 4, 5 }));
    }

    [Test]
    public async Task BeloteQuickMatchSeatsBlockedPlayersAtDifferentTables()
    {
        var blocks = await AnaBlockedBoris();
        var rooms = Rooms(blocks);
        rooms.FindMatch("ana", "Ana", _ana);
        rooms.FindMatch("boris", "Boris", _boris);
        rooms.FindMatch("c", "Player C");
        rooms.FindMatch("d", "Player D");
        rooms.FindMatch("e", "Player E");

        var first = rooms.ProcessQuickMatches().Single();
        Assert.That(first.Sessions.Keys, Is.EquivalentTo(new[] { "ana", "c", "d", "e" }));
        Assert.That(rooms.QueuedConnections(), Is.EqualTo(new[] { "boris" }));

        _clock.Now = _clock.Now.AddSeconds(21);
        var second = rooms.ProcessQuickMatches().Single();
        Assert.That(second.Sessions.Keys, Is.EqualTo(new[] { "boris" }));
        Assert.That(second.Sessions["boris"].Room.Players.Count(player => player.IsBot), Is.EqualTo(3));
    }

    [Test]
    public async Task TwoBlockedPlayersAloneInTheQueueEachGetBots()
    {
        var blocks = await AnaBlockedBoris();
        var rooms = Rooms(blocks);
        rooms.FindMatch("boris", "Boris", _boris);
        rooms.FindMatch("ana", "Ana", _ana);

        _clock.Now = _clock.Now.AddSeconds(21);
        var tables = rooms.ProcessQuickMatches();
        Assert.That(tables.Select(table => table.Sessions.Keys.Single()), Is.EqualTo(new[] { "boris", "ana" }));
        Assert.That(tables.Select(table => table.RoomCode).Distinct().Count(), Is.EqualTo(2));
    }

    [Test]
    public async Task SantaseQuickMatchNeverPairsBlockedPlayers()
    {
        var blocks = await AnaBlockedBoris();
        var rooms = Santase(blocks);
        rooms.FindMatch("ana", "Ana", _ana);
        rooms.FindMatch("boris", "Boris", _boris);
        Assert.That(rooms.ProcessQuickMatches(), Is.Empty, "no pair is possible yet");

        rooms.FindMatch("vera", "Vera", _vera);
        var pair = rooms.ProcessQuickMatches().Single();
        Assert.That(pair.Sessions.Keys, Is.EquivalentTo(new[] { "ana", "vera" }));

        _clock.Now = _clock.Now.AddSeconds(21);
        var alone = rooms.ProcessQuickMatches().Single();
        Assert.That(alone.Sessions.Keys, Is.EqualTo(new[] { "boris" }));
        Assert.That(alone.Sessions["boris"].Snapshot.Players.Count(player => player.IsBot), Is.EqualTo(1));
    }

    [Test]
    public async Task BeloteSnapshotsMuteTheBlockedSeatOnlyForTheBlockerAndNeverRevealAccounts()
    {
        var blocks = await AnaBlockedBoris();
        var rooms = Rooms(blocks);
        var room = rooms.CreateRoom("ana", "Ana");
        rooms.JoinRoom("boris", room.Code, "Boris");
        rooms.JoinRoom("guest", room.Code, "Guest");
        rooms.SetAccount("ana", new PlayerAccount(_ana, null));
        rooms.SetAccount("boris", new PlayerAccount(_boris, null));

        var borisSeat = rooms.GetSnapshot(room.Code).Players.Single(player => player.DisplayName == "Boris").Seat;
        var anaView = rooms.SyncRoom("ana");
        Assert.Multiple(() =>
        {
            Assert.That(anaView.MutedSeats, Is.EqualTo(new[] { borisSeat }));
            Assert.That(rooms.SyncRoom("boris").MutedSeats, Is.Empty);
            Assert.That(rooms.SyncRoom("guest").MutedSeats, Is.Empty);
            var json = JsonSerializer.Serialize(anaView, Web);
            Assert.That(json, Does.Not.Contain(_ana.ToString()).And.Not.Contain(_boris.ToString()));
        });
    }

    [Test]
    public async Task OnlySignedInPlayersCanBlockAndOnlyPlayersWithAccounts()
    {
        var blocks = await AnaBlockedBoris();
        var rooms = Rooms(blocks);
        var room = rooms.CreateRoom("ana", "Ana");
        rooms.JoinRoom("guest", room.Code, "Guest");
        rooms.JoinRoom("vera", room.Code, "Vera");
        rooms.FillWithBots("ana");
        var players = rooms.GetSnapshot(room.Code).Players;
        string Seat(string name) => players.Single(player => player.DisplayName == name).Seat;
        var botSeat = players.First(player => player.IsBot).Seat;

        Assert.Throws<InvalidOperationException>(() => rooms.AccountTarget("ana", Seat("Vera")), "the blocker must be signed in");
        rooms.SetAccount("ana", new PlayerAccount(_ana, null));
        rooms.SetAccount("vera", new PlayerAccount(_vera, null));
        Assert.Multiple(() =>
        {
            Assert.Throws<InvalidOperationException>(() => rooms.AccountTarget("ana", Seat("Guest")));
            Assert.Throws<InvalidOperationException>(() => rooms.AccountTarget("ana", botSeat));
            Assert.Throws<InvalidOperationException>(() => rooms.AccountTarget("ana", Seat("Ana")));
            Assert.Throws<ArgumentException>(() => rooms.AccountTarget("ana", "Middle"));
            Assert.That(rooms.AccountTarget("ana", Seat("Vera")), Is.EqualTo((_ana, _vera)));
        });
    }

    [Test]
    public async Task SantaseSnapshotsMuteABlockedOpponent()
    {
        var blocks = await AnaBlockedBoris();
        var rooms = Santase(blocks);
        var session = rooms.Create("ana", "Ana");
        rooms.Join("boris", session.Snapshot.Code, "Boris");
        rooms.SetAccount("ana", new PlayerAccount(_ana, null));
        rooms.SetAccount("boris", new PlayerAccount(_boris, null));
        var borisSeat = rooms.Views(session.Snapshot.Code).Single(view => view.Connection == "boris").Snapshot.YourSeat;

        var views = rooms.Views(session.Snapshot.Code).ToDictionary(view => view.Connection, view => view.Snapshot);
        Assert.Multiple(() =>
        {
            Assert.That(views["ana"].MutedSeats, Is.EqualTo(new[] { borisSeat }));
            Assert.That(views["boris"].MutedSeats, Is.Empty);
            Assert.That(rooms.AccountTarget("ana", borisSeat), Is.EqualTo((_ana, _boris)));
        });
    }

    [Test]
    public async Task BlockingEndsTheFriendshipAndRefusesNewRequestsEitherWay()
    {
        var friends = new InMemoryFriendStore();
        var blocks = new BlockList(new InMemoryBlockStore());
        await friends.Request(_ana, _boris, None);
        await friends.Request(_boris, _ana, None);
        Assert.That(await friends.AreFriends(_ana, _boris, None), Is.True);

        Assert.That(await BlockEndpoints.Apply(_ana, _boris, blocks, friends, null, None), Is.True);
        Assert.That(await friends.AreFriends(_ana, _boris, None), Is.False);

        var borisCode = await friends.Code(_boris, None);
        var anaCode = await friends.Code(_ana, None);
        var fromAna = await FriendEndpoints.Request(new FriendRequestBody(borisCode, null), SignedIn(_ana), friends, null, None, blocks);
        var fromBoris = await FriendEndpoints.Request(new FriendRequestBody(anaCode, null), SignedIn(_boris), friends, null, None, blocks);
        Assert.Multiple(() =>
        {
            Assert.That(fromAna.Result, Is.InstanceOf<NotFound<FriendRequestView>>());
            Assert.That(fromBoris.Result, Is.InstanceOf<NotFound<FriendRequestView>>(), "the blocked player can't tell they were blocked");
        });

        var list = await BlockEndpoints.List(SignedIn(_ana), blocks, None);
        Assert.That(((Ok<IReadOnlyList<FriendPerson>>)list.Result).Value!.Select(person => person.Id), Is.EqualTo(new[] { _boris }));
        await blocks.Unblock(_ana, _boris);
        var again = await FriendEndpoints.Request(new FriendRequestBody(borisCode, null), SignedIn(_ana), friends, null, None, blocks);
        Assert.That(((Ok<FriendRequestView>)again.Result).Value!.Result, Is.EqualTo("requested"));
    }

    [Test]
    public void TheMigrationCascadesWhenEitherAccountIsDeleted()
    {
        var sql = DatabaseMigrator.Embedded().Single(migration => migration.Id == "007_blocks").Sql;
        Assert.That(sql.Split("references auth.users (id) on delete cascade").Length - 1, Is.EqualTo(2));
    }
}
