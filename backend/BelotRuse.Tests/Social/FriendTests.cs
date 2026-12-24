using System.Security.Claims;
using BelotRuse.Api.Accounts;
using BelotRuse.Api.Poker;
using BelotRuse.Api.Rooms;
using BelotRuse.Api.Santase;
using BelotRuse.Api.Social;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using Microsoft.AspNetCore.Http.HttpResults;
using NUnit.Framework;

namespace BelotRuse.Tests.Social;

public sealed class FriendTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private static readonly CancellationToken None = CancellationToken.None;
    private static ClaimsPrincipal SignedIn(Guid id) => new(new ClaimsIdentity([new Claim("sub", id.ToString())], "test"));

    private static SantaseRooms Santase() => new(TimeProvider.System, new RoomLifecycleOptions(), new ActionTimingOptions());

    private static RoomManager Rooms()
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        return new RoomManager(deals, new BiddingService(deals), new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements), announcements, new DropCardsService(), new RuseScoringOptions());
    }

    [Test]
    public void FriendCodesAreEightUnambiguousCharactersAndForgiveFormatting()
    {
        var code = FriendRules.NewCode();
        Assert.Multiple(() =>
        {
            Assert.That(code, Has.Length.EqualTo(8));
            Assert.That(code.All(FriendRules.CodeCharacters.Contains));
            Assert.That(FriendRules.Normalize(" abcd-efgh "), Is.EqualTo("ABCDEFGH"));
            Assert.That(FriendRules.Normalize("ABCD EFG0"), Is.Null, "0 and O are never used");
            Assert.That(FriendRules.Normalize("ABCDEFG"), Is.Null);
            Assert.That(FriendRules.Normalize(null), Is.Null);
        });
    }

    [Test]
    public async Task ARequestBecomesAFriendshipWhenAcceptedOrAskedBack()
    {
        var store = new InMemoryFriendStore();
        Guid ana = Guid.NewGuid(), boris = Guid.NewGuid(), vera = Guid.NewGuid();

        Assert.That(await store.Request(ana, ana, None), Is.EqualTo(FriendRequestResult.Self));
        Assert.That(await store.Request(ana, boris, None), Is.EqualTo(FriendRequestResult.Requested));
        Assert.That(await store.Request(ana, boris, None), Is.EqualTo(FriendRequestResult.AlreadyRequested));
        var borisView = await store.List(boris, None);
        Assert.That(borisView.Incoming.Select(person => person.Id), Is.EqualTo(new[] { ana }));
        Assert.That((await store.List(ana, None)).Outgoing.Select(person => person.Id), Is.EqualTo(new[] { boris }));
        Assert.That(await store.AreFriends(ana, boris, None), Is.False);

        Assert.That(await store.Request(boris, ana, None), Is.EqualTo(FriendRequestResult.Accepted), "asking back accepts");
        Assert.That(await store.AreFriends(boris, ana, None), Is.True);
        Assert.That(await store.Request(ana, boris, None), Is.EqualTo(FriendRequestResult.AlreadyFriends));

        await store.Request(vera, ana, None);
        Assert.That(await store.Accept(ana, vera, None), Is.True);
        Assert.That(await store.Accept(ana, vera, None), Is.False, "nothing left to accept");
        Assert.That(await store.FriendIds(ana, None), Is.EquivalentTo(new[] { boris, vera }));

        Assert.That(await store.Remove(ana, boris, None), Is.True);
        Assert.That(await store.FriendIds(boris, None), Is.Empty);
        Assert.That(await store.Remove(ana, boris, None), Is.False);
    }

    [Test]
    public async Task PendingRequestsAreCapped()
    {
        var store = new InMemoryFriendStore();
        var me = Guid.NewGuid();
        for (var index = 0; index < FriendRules.MaxOutgoing; index++)
            Assert.That(await store.Request(me, Guid.NewGuid(), None), Is.EqualTo(FriendRequestResult.Requested));
        Assert.That(await store.Request(me, Guid.NewGuid(), None), Is.EqualTo(FriendRequestResult.TooManyRequests));
    }

    [Test]
    public async Task SuggestionsArePeopleYouPlayedWithWhoAreNotFriendsYet()
    {
        var matches = new InMemoryMatchStore();
        var store = new InMemoryFriendStore(matches);
        Guid me = Guid.NewGuid(), partner = Guid.NewGuid(), rival = Guid.NewGuid(), stranger = Guid.NewGuid();
        await matches.Save(new MatchRecord(MatchRecord.Belote, false, [
            new MatchSeat(0, me, "Аз", false, 0, 1), new MatchSeat(1, rival, "Съперник", false, 1, 2),
            new MatchSeat(2, partner, "Партньор", false, 0, 1), new MatchSeat(3, null, "Гост", false, 1, 2)]), None);
        await store.Request(me, partner, None);
        await store.Request(partner, me, None);

        var view = await store.List(me, None);
        Assert.That(view.Suggestions.Select(person => person.Id), Is.EqualTo(new[] { rival }));
        Assert.That(await store.PlayedTogether(me, rival, None), Is.True);
        Assert.That(await store.PlayedTogether(me, stranger, None), Is.False);
    }

    [Test]
    public async Task OnlyTableMatesOrCodeHoldersCanBeAsked()
    {
        var matches = new InMemoryMatchStore();
        var store = new InMemoryFriendStore(matches);
        Guid me = Guid.NewGuid(), mate = Guid.NewGuid(), stranger = Guid.NewGuid();
        await matches.Save(new MatchRecord(MatchRecord.Poker, false, [new MatchSeat(0, me, "Аз", false, null, 1), new MatchSeat(1, mate, "Б", false, null, 2)]), None);

        var byStrangerId = await FriendEndpoints.Request(new FriendRequestBody(null, stranger), SignedIn(me), store, null, None);
        Assert.That(byStrangerId.Result, Is.TypeOf<NotFound<FriendRequestView>>(), "an id alone must not reach someone you never met");

        var byMateId = (Ok<FriendRequestView>)(await FriendEndpoints.Request(new FriendRequestBody(null, mate), SignedIn(me), store, null, None)).Result;
        Assert.That(byMateId.Value!.Result, Is.EqualTo("requested"));

        var code = await store.Code(stranger, None);
        var byCode = (Ok<FriendRequestView>)(await FriendEndpoints.Request(new FriendRequestBody(code.ToLowerInvariant(), null), SignedIn(me), store, null, None)).Result;
        Assert.That(byCode.Value!.Result, Is.EqualTo("requested"));

        Assert.That((await FriendEndpoints.Request(new FriendRequestBody("???", null), SignedIn(me), store, null, None)).Result, Is.TypeOf<BadRequest<string>>());
        Assert.That((await FriendEndpoints.Request(new FriendRequestBody(null, mate), new ClaimsPrincipal(new ClaimsIdentity()), store, null, None)).Result,
            Is.TypeOf<UnauthorizedHttpResult>());
    }

    [Test]
    public void PresenceShowsOnlineFriendsAndTheTableTheySitAt()
    {
        var rooms = Rooms();
        var poker = new PokerRooms(TimeProvider.System, new RoomLifecycleOptions());
        var presence = new Presence(rooms, poker, Santase(), TimeProvider.System);
        Guid ana = Guid.NewGuid(), boris = Guid.NewGuid();

        Assert.That(presence.Join("ana-1", ana, [boris]), Is.True);
        Assert.That(presence.Join("ana-2", ana, [boris]), Is.False, "a second tab is not a new arrival");
        Assert.That(presence.Status(boris).State, Is.EqualTo(FriendPresence.Offline));
        Assert.That(presence.Status(ana).State, Is.EqualTo(FriendPresence.Online));

        var code = rooms.CreateRoom("ana-game", "Ана").Code;
        rooms.SetAccount("ana-game", new PlayerAccount(ana, null));
        Assert.That(presence.Status(ana), Is.EqualTo(new FriendPresence(ana, FriendPresence.Playing, TableSeat.Belote, code, false)));

        var pokerCode = poker.Create("boris-game", "Борис").Snapshot.Code;
        poker.SetAccount("boris-game", new PlayerAccount(boris, null));
        Assert.That(presence.Status(boris), Is.EqualTo(new FriendPresence(boris, FriendPresence.Playing, TableSeat.Poker, pokerCode, false)),
            "a seat shows even when the friend has no social connection");
        Assert.That(presence.FriendStatuses(ana).Single().Id, Is.EqualTo(boris));
        Assert.That(presence.FriendStatuses(boris), Is.Empty, "only signed-in social connections can ask");

        Assert.That(presence.Leave("ana-1"), Is.Null);
        Assert.That(presence.Leave("ana-2"), Is.EqualTo(ana));
        Assert.That(presence.Leave("ana-2"), Is.Null);
    }

    [Test]
    public void InvitesNeedAFriendshipAnOpenTableAndAPause()
    {
        var rooms = Rooms();
        var clock = new Clock();
        var presence = new Presence(rooms, new PokerRooms(TimeProvider.System, new RoomLifecycleOptions()), Santase(), clock);
        Guid ana = Guid.NewGuid(), boris = Guid.NewGuid(), vera = Guid.NewGuid();

        Assert.That(presence.Invite(ana, boris).Result, Is.EqualTo(InviteResult.NotSignedIn));
        presence.Join("ana", ana, [boris]);
        Assert.That(presence.Invite(ana, vera).Result, Is.EqualTo(InviteResult.NotFriends));
        Assert.That(presence.Invite(ana, boris).Result, Is.EqualTo(InviteResult.FriendOffline));
        presence.Join("boris", boris, [ana]);
        Assert.That(presence.Invite(ana, boris).Result, Is.EqualTo(InviteResult.NotSeated));

        var code = rooms.CreateRoom("ana-game", "Ана").Code;
        rooms.SetAccount("ana-game", new PlayerAccount(ana, "/api/avatars/a?v=1"));
        var (result, invite) = presence.Invite(ana, boris);
        Assert.That(result, Is.EqualTo(InviteResult.Sent));
        Assert.That(invite, Is.EqualTo(new TableInvite(ana, "Ана", "/api/avatars/a?v=1", TableSeat.Belote, code)));
        Assert.That(presence.Invite(ana, boris).Result, Is.EqualTo(InviteResult.TooSoon));
        clock.Now += Presence.InviteInterval;
        Assert.That(presence.Invite(ana, boris).Result, Is.EqualTo(InviteResult.Sent));

        rooms.FillWithBots("ana-game");
        rooms.StartGame("ana-game");
        clock.Now += Presence.InviteInterval;
        Assert.That(presence.Invite(ana, boris).Result, Is.EqualTo(InviteResult.TableStarted));
    }

    [Test]
    public void AFriendWhoIsAwayCanBeInvitedByANotificationButNotOften()
    {
        var rooms = Rooms();
        var clock = new Clock();
        var presence = new Presence(rooms, new PokerRooms(TimeProvider.System, new RoomLifecycleOptions()), Santase(), clock);
        Guid ana = Guid.NewGuid(), boris = Guid.NewGuid(), vera = Guid.NewGuid();
        presence.Join("ana", ana, [boris]);
        rooms.CreateRoom("ana-game", "Ана");
        rooms.SetAccount("ana-game", new PlayerAccount(ana, null));

        Assert.That(presence.Invite(ana, vera, notifiable: true).Result, Is.EqualTo(InviteResult.NotFriends));
        Assert.That(presence.Invite(ana, boris, notifiable: true).Result, Is.EqualTo(InviteResult.Sent));
        clock.Now += Presence.InviteInterval;
        Assert.That(presence.Invite(ana, boris, notifiable: true).Result, Is.EqualTo(InviteResult.TooSoon));
        presence.Leave("ana");
        presence.Join("ana-again", ana, [boris]);
        Assert.That(presence.Invite(ana, boris, notifiable: true).Result, Is.EqualTo(InviteResult.TooSoon), "reconnecting doesn't reset the pause");
        clock.Now += Presence.AwayInviteInterval;
        Assert.That(presence.Invite(ana, boris, notifiable: true).Result, Is.EqualTo(InviteResult.Sent));
    }

    [Test]
    public async Task WithoutAccountsTheSocialHubSaysNoToEveryone()
    {
        var presence = new Presence(Rooms(), new PokerRooms(TimeProvider.System, new RoomLifecycleOptions()), Santase(), TimeProvider.System);
        var hub = new SocialHub(presence, new NoPlayerAccounts(), new EmptyServices());
        Assert.That(await hub.Hello("token"), Is.False);
    }

    private sealed class EmptyServices : IServiceProvider
    {
        public object? GetService(Type serviceType) => null;
    }
}
