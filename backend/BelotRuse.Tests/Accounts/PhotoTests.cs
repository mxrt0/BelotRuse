using System.Security.Claims;
using BelotRuse.Api.Accounts;
using BelotRuse.Api.Poker;
using BelotRuse.Api.Rooms;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;

namespace BelotRuse.Tests.Accounts;

public class PhotoTests
{
    private static readonly Guid UserId = Guid.Parse("0b7a3c1e-2d4f-4a6b-8c9d-1e2f3a4b5c6d");
    private static ClaimsPrincipal SignedIn(Guid id) => new(new ClaimsIdentity([new Claim("sub", id.ToString())], "test"));

    private static byte[] Image(params byte[] header) => [.. header, .. new byte[64]];
    private static readonly byte[] Webp = Image((byte)'R', (byte)'I', (byte)'F', (byte)'F', 1, 2, 3, 4, (byte)'W', (byte)'E', (byte)'B', (byte)'P');
    private static readonly byte[] Jpeg = Image(0xFF, 0xD8, 0xFF, 0xE0);
    private static readonly byte[] Png = Image(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A);

    [Test]
    public void OnlyWebpJpegAndPngAreRecognised()
    {
        Assert.Multiple(() =>
        {
            Assert.That(PhotoRules.Detect(Webp), Is.EqualTo("image/webp"));
            Assert.That(PhotoRules.Detect(Jpeg), Is.EqualTo("image/jpeg"));
            Assert.That(PhotoRules.Detect(Png), Is.EqualTo("image/png"));
            Assert.That(PhotoRules.Detect("<svg onload=alert(1)>"u8.ToArray()), Is.Null);
            Assert.That(PhotoRules.Detect(Image((byte)'G', (byte)'I', (byte)'F', (byte)'8')), Is.Null);
            Assert.That(PhotoRules.Detect([0xFF, 0xD8]), Is.Null);
        });
    }

    [Test]
    public async Task PlayersUploadReplaceAndRemoveTheirOwnPhoto()
    {
        var store = new InMemoryProfileStore();
        var user = SignedIn(UserId);

        var bad = await AccountEndpoints.PutPhoto(user, store, "not an image at all"u8.ToArray(), CancellationToken.None);
        Assert.That(bad.Result, Is.TypeOf<BadRequest<string>>());

        var first = (Ok<PhotoView>)(await AccountEndpoints.PutPhoto(user, store, Webp, CancellationToken.None)).Result;
        var second = (Ok<PhotoView>)(await AccountEndpoints.PutPhoto(user, store, Jpeg, CancellationToken.None)).Result;
        Assert.That(first.Value!.Photo, Does.StartWith($"/api/avatars/{UserId}?v="));
        Assert.That(second.Value!.Photo, Is.Not.EqualTo(first.Value.Photo), "Each upload needs a new address so caches refresh.");

        var profile = (Ok<ProfileView>)(await AccountEndpoints.Get(user, store, CancellationToken.None)).Result;
        Assert.That(profile.Value!.Photo, Is.EqualTo(second.Value.Photo));

        var context = new DefaultHttpContext();
        context.Request.QueryString = new QueryString(second.Value.Photo![second.Value.Photo.IndexOf('?')..]);
        var served = await AccountEndpoints.ServePhoto(UserId, context, store, CancellationToken.None);
        Assert.That(served, Is.TypeOf<FileContentHttpResult>());
        Assert.That(((FileContentHttpResult)served).ContentType, Is.EqualTo("image/jpeg"));
        Assert.That(context.Response.Headers.CacheControl.ToString(), Does.Contain("immutable"));

        await AccountEndpoints.DeletePhoto(user, store, CancellationToken.None);
        Assert.That(await AccountEndpoints.ServePhoto(UserId, new DefaultHttpContext(), store, CancellationToken.None), Is.TypeOf<NotFound>());
        var after = (Ok<ProfileView>)(await AccountEndpoints.Get(user, store, CancellationToken.None)).Result;
        Assert.That(after.Value!.Photo, Is.Null);
    }

    [Test]
    public async Task GuestsAndBadTokensNeverGetAPhoto()
    {
        Assert.That(await new NoPlayerAccounts().Identify("anything"), Is.Null);
        var anonymous = await AccountEndpoints.PutPhoto(new ClaimsPrincipal(new ClaimsIdentity()), new InMemoryProfileStore(), Webp, CancellationToken.None);
        Assert.That(anonymous.Result, Is.TypeOf<UnauthorizedHttpResult>());
    }

    [Test]
    public void BeloteSeatsShowThePhotoTheServerSetButBotsNever()
    {
        var deals = new DealService();
        var announcements = new AnnouncementService();
        var rooms = new RoomManager(deals, new BiddingService(deals),
            new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements),
            announcements, new DropCardsService(), new RuseScoringOptions());
        var code = rooms.CreateRoom("host", "Host").Code;
        rooms.JoinRoom("guest", code, "Guest");
        rooms.FillWithBots("host");

        var room = rooms.SetAccount("guest", new PlayerAccount(Guid.NewGuid(), "/api/avatars/x?v=1"));
        Assert.That(room.Players.Single(player => player.DisplayName == "Guest").Photo, Is.EqualTo("/api/avatars/x?v=1"));
        Assert.That(room.Players.Where(player => player.DisplayName != "Guest").Select(player => player.Photo), Is.All.Null);

        var rated = rooms.SetAccount("guest", new PlayerAccount(Guid.NewGuid(), null, 1234));
        Assert.That(rated.Players.Single(player => player.DisplayName == "Guest").Rating, Is.EqualTo(1234), "the rank badge needs the rating");
        Assert.That(rated.Players.Where(player => player.DisplayName != "Guest").Select(player => player.Rating), Is.All.Null);

        Assert.That(rooms.SetAccount("guest", null).Players.Single(player => player.DisplayName == "Guest").Photo, Is.Null);
        Assert.Throws<InvalidOperationException>(() => rooms.SetAccount("stranger", new PlayerAccount(Guid.NewGuid(), "/api/avatars/y?v=1")));
    }

    [Test]
    public void PokerSeatsShowThePhotoTheServerSet()
    {
        var rooms = new PokerRooms(TimeProvider.System, new RoomLifecycleOptions());
        var code = rooms.Create("host", "Host").Snapshot.Code;
        rooms.Join("guest", code, "Guest");
        rooms.FillWithBots("host");

        rooms.SetAccount("host", new PlayerAccount(Guid.NewGuid(), "/api/avatars/h?v=7"));
        var seen = rooms.Sync("guest").Players;
        Assert.That(seen.Single(player => player.Name == "Host").Photo, Is.EqualTo("/api/avatars/h?v=7"));
        Assert.That(seen.Where(player => player.Name != "Host").Select(player => player.Photo), Is.All.Null);
        Assert.Throws<InvalidOperationException>(() => rooms.SetAccount("stranger", null));
    }
}
