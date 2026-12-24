using System.Security.Claims;
using BelotRuse.Api.Accounts;
using BelotRuse.Api.Cups;
using Microsoft.AspNetCore.Http.HttpResults;

namespace BelotRuse.Tests.Accounts;

[TestFixture]
public sealed class PlayerPageTests
{
    private readonly Guid _me = Guid.NewGuid();
    private readonly Guid _stranger = Guid.NewGuid();
    private readonly Guid _friend = Guid.NewGuid();
    private readonly Guid _blocked = Guid.NewGuid();
    private InMemoryProfileStore _profiles = null!;
    private InMemoryMatchStore _matches = null!;
    private InMemoryFriendStore _friends = null!;
    private BlockList _blocks = null!;
    private PlayerPages _pages = null!;
    private Guid _page;

    [SetUp]
    public async Task SetUp()
    {
        _profiles = new InMemoryProfileStore();
        _matches = new InMemoryMatchStore();
        _friends = new InMemoryFriendStore(_matches, _profiles.DisplayName);
        _blocks = new BlockList(new InMemoryBlockStore());
        _pages = new PlayerPages(_profiles, _friends, _blocks);
        await _profiles.Save(_me, new Profile("Ана", new ProfileSettings { Avatar = "fox", Color = "gold" }), default);
        _page = (await _profiles.Address(_me, default)).PublicId;
        await _friends.Request(_friend, _me, default);
        await _friends.Accept(_me, _friend, default);
    }

    private Task<PlayerView?> Open(Guid viewer, IAchievementStore? achievements = null) =>
        PlayerEndpoints.View(viewer, _page, _pages, _matches, achievements ?? new InMemoryAchievementStore(TimeProvider.System), new InMemoryCupStore(), default);

    private static MatchRecord Game(Guid winner, Guid loser) => new(MatchRecord.Santase, HasBots: false,
        [new MatchSeat(0, winner, "Ана", false, null, 1), new MatchSeat(1, loser, "Борис", false, null, 2)], [11, 4]);

    [TestCase(null, true, true)]
    [TestCase(ProfileRules.Players, true, true)]
    [TestCase(ProfileRules.Friends, false, true)]
    [TestCase(ProfileRules.Nobody, false, false)]
    public async Task ThePlayerDecidesWhoOpensTheirPage(string? visibility, bool stranger, bool friend)
    {
        if (visibility is not null) await _profiles.SetVisibility(_me, visibility, default);
        Assert.That(await Open(_stranger), stranger ? Is.Not.Null : Is.Null);
        Assert.That(await Open(_friend), friend ? Is.Not.Null : Is.Null);
        Assert.That((await Open(_me))?.Relation, Is.EqualTo("you"), "always open to its owner");
    }

    [Test]
    public async Task ABlockEitherWayLooksLikeAnUnknownPage()
    {
        await _blocks.Block(_me, _blocked);
        await _blocks.Block(_stranger, _me);
        Assert.That(await Open(_blocked), Is.Null, "blocked by the player");
        Assert.That(await Open(_stranger), Is.Null, "blocked the player");
        Assert.That(await _pages.Find(_friend, Guid.NewGuid(), default), Is.Null);
        Assert.That(await _pages.Find(_friend, _me, default), Is.Null, "the account id opens nothing");
    }

    [Test]
    public async Task ItShowsTotalsAndEarnedAchievementsOnly()
    {
        var achievements = new InMemoryAchievementStore(TimeProvider.System);
        await _matches.Save(Game(_me, _friend), default);
        await achievements.Record(Game(_me, _friend), default);
        var view = (await Open(_friend, achievements))!;
        Assert.Multiple(() =>
        {
            Assert.That((view.Name, view.Avatar, view.Color, view.Relation), Is.EqualTo(("Ана", "fox", "gold", "friends")));
            Assert.That(view.Santase, Is.EqualTo(new MatchStats(1, 1)));
            Assert.That(view.Belote, Is.EqualTo(new MatchStats(0, 0)));
            Assert.That(view.SantaseRating, Is.GreaterThan(1000));
            Assert.That(view.BeloteRating, Is.Null);
            Assert.That(view.Achievements, Is.EquivalentTo(new[] { "first-game", "first-win" }));
        });
        // Nothing about the account or its history may appear, whatever is added to the view later.
        var json = System.Text.Json.JsonSerializer.Serialize(view, new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web));
        Assert.That(json, Does.Not.Contain(_me.ToString()).And.Not.Contain("Борис").And.Not.Contain("recent").And.Not.Contain("finishedAt").And.Not.Contain("earnedAt"));
    }

    [Test]
    public async Task AFriendRequestFromThePageFollowsTheUsualRules()
    {
        static ClaimsPrincipal User(Guid id) => new(new ClaimsIdentity([new Claim("sub", id.ToString())], "test"));
        async Task<string> Ask(Guid from) => (await FriendEndpoints.Request(new FriendRequestBody(null, null) { PlayerId = _page },
            User(from), _friends, null, default, _blocks, _pages)).Result switch
        {
            Ok<FriendRequestView> ok => ok.Value!.Result,
            NotFound<FriendRequestView> => "missing",
            var other => other?.GetType().Name ?? ""
        };

        Assert.That((await Open(_stranger))!.Relation, Is.EqualTo("none"));
        Assert.That(await Ask(_stranger), Is.EqualTo("missing"), "never played together");
        await _matches.Save(Game(_me, _stranger), default);
        Assert.That((await Open(_stranger))!.Relation, Is.EqualTo("canAdd"));
        await _profiles.SetVisibility(_me, ProfileRules.Nobody, default);
        Assert.That(await Ask(_stranger), Is.EqualTo("missing"), "a hidden page can't be asked from");
        await _profiles.SetVisibility(_me, ProfileRules.Players, default);
        Assert.That(await Ask(_stranger), Is.EqualTo("requested"));
        Assert.That((await Open(_stranger))!.Relation, Is.EqualTo("requested"));
        Assert.That(await Ask(_friend), Is.EqualTo("alreadyFriends"));
    }

    [Test]
    public async Task ListsCarryThePageButNeverTheAccount()
    {
        for (var game = 0; game < LeaderboardRules.MinimumGames; game++) await _matches.Save(Game(_me, _stranger), default);
        await _profiles.SetVisibility(_me, ProfileRules.Nobody, default);
        var rows = await new Leaderboard(_matches, TimeProvider.System, _profiles).Get(MatchRecord.Santase, null, default);
        Assert.That(rows.Single(row => row.Name == "Ана").PlayerId, Is.EqualTo(_page), "also for a hidden page, so the link gives nothing away");
        Assert.That(rows.Single(row => row.Name == "Борис").PlayerId, Is.Null, "no profile yet");
        await _profiles.DeleteAccount(_me, default);
        Assert.That(await _profiles.FindPublic(_page, default), Is.Null);
    }
}
