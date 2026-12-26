using System.Security.Claims;
using BelotRuse.Api.Accounts;
using BelotRuse.Api.Poker;
using BelotRuse.Api.Rooms;
using BelotRuse.Api.Santase;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.Extensions.Logging.Abstractions;

namespace BelotRuse.Tests.Accounts;

public sealed class NameRulesTests
{
    private static readonly DateTimeOffset Now = new(2030, 1, 1, 12, 0, 0, TimeSpan.Zero);

    [TestCase("  Иван   Петров ", "Иван Петров")]
    [TestCase("Ани", "Ани")]
    [TestCase("1234567890123456", "1234567890123456")]
    [TestCase("Ботев", "Ботев")]
    [TestCase("Botany", "Botany")]
    [TestCase("Администрина", "Администрина")]
    public void GoodNamesAreKept(string typed, string saved) => Assert.That(NameRules.Check(typed), Is.EqualTo(saved));

    [TestCase("")]
    [TestCase("   ")]
    [TestCase(null)]
    [TestCase("Жо")]
    [TestCase("12345678901234567")]
    public void NamesHave3To16Characters(string? name) =>
        Assert.That(() => NameRules.Check(name), Throws.ArgumentException.With.Message.EqualTo(NameRules.WrongLength));

    [TestCase("Admin")]
    [TestCase("ADMIN 7")]
    [TestCase("Adm1n")]
    [TestCase("admin99")]
    [TestCase("A d m i n")]
    [TestCase("Аdmin")] // A Cyrillic А.
    [TestCase("Админ")]
    [TestCase("Moderator")]
    [TestCase("Модератор")]
    [TestCase("Support")]
    [TestCase("Kartarena")]
    [TestCase("Kartarena.bg")]
    [TestCase("Картарена екип")]
    [TestCase("Бот Асо")]
    [TestCase("putka")]
    [TestCase("Ив\u200bан")]
    [TestCase("Ив\u0007ан")]
    public void ReservedOffensiveAndInvisibleNamesAreRefused(string name) =>
        Assert.That(() => NameRules.Check(name), Throws.ArgumentException.With.Message.EqualTo(NameFilter.Rejected));

    [Test]
    public void AutomaticNamesAlwaysFit()
    {
        Assert.Multiple(() =>
        {
            Assert.That(NameRules.Automatic("Martin", 0), Is.EqualTo("Martin"));
            Assert.That(NameRules.Automatic("Александър Константинов", 0), Is.EqualTo("Александър"));
            Assert.That(NameRules.Automatic("Martin", 1), Does.Match(@"^Martin \d{1,2}$"));
            foreach (var wanted in new[] { "", "Жо", "Admin", "putka", null }) Assert.That(NameRules.Automatic(wanted, 0), Does.Match(@"^Играч \d{4,5}$"));
            foreach (var wanted in new[] { "Александър Константинов", "ABCDEFGHIJKLMNOPQRSTU", "😀😀😀😀😀😀😀😀😀😀", "Martin" })
                for (var attempt = 0; attempt < 12; attempt++)
                    Assert.That(NameRules.Problem(NameRules.Automatic(wanted, attempt)), Is.EqualTo(NameProblem.None), wanted);
        });
    }

    private static ClaimsPrincipal As(Guid id) => new(new ClaimsIdentity([new Claim("sub", id.ToString())]));

    [Test]
    public async Task ANameChangesOnceInThirtyDaysAndOnlyThroughItsOwnAddress()
    {
        var store = new InMemoryProfileStore();
        var (me, other) = (Guid.NewGuid(), Guid.NewGuid());
        await store.Save(me, new Profile("Martin", new ProfileSettings()), default);
        await store.Save(other, new Profile("MARTIN", new ProfileSettings()), default);
        Assert.That(store.DisplayName(other), Does.Match(@"^MARTIN \d+$"));

        async Task<NameView> Change(Guid who, string? name, DateTimeOffset at) => (await AccountEndpoints.PutName(As(who), store, name, at, default)).Result switch
        {
            Ok<NameView> ok => ok.Value!,
            BadRequest<NameView> bad => bad.Value!,
            Conflict<NameView> conflict => conflict.Value!,
            var result => throw new InvalidOperationException(result.ToString())
        };
        Assert.That(await Change(me, "Martin", Now), Is.EqualTo(new NameView("Martin", null)), "the same name uses nothing up");
        Assert.That(await Change(me, "Ma", Now), Is.EqualTo(new NameView("Martin", null, "length")));
        Assert.That(await Change(me, null, Now), Is.EqualTo(new NameView("Martin", null, "length")));
        Assert.That(await Change(me, "Admin", Now), Is.EqualTo(new NameView("Martin", null, "notAllowed")));
        Assert.That(await Change(other, "martin", Now), Has.Property("Problem").EqualTo("taken"));
        Assert.That(await Change(me, " Marto ", Now), Is.EqualTo(new NameView("Marto", Now.AddDays(30))));
        Assert.That(await Change(me, "Martin", Now.AddDays(30).AddSeconds(-1)), Is.EqualTo(new NameView("Marto", Now.AddDays(30), "tooSoon")));
        Assert.That(await Change(other, "Martin", Now.AddDays(1)), Has.Property("Problem").Null, "the old name is free again");
        Assert.That(await Change(me, "Marty", Now.AddDays(30)), Is.EqualTo(new NameView("Marty", Now.AddDays(60))));

        await AccountEndpoints.Put(As(me), store, """{"displayName":"Another","settings":{"avatar":"owl"}}""", default);
        Assert.That(await store.GetOrCreate(me, default), Is.EqualTo(new Profile("Marty", new ProfileSettings { Avatar = "owl" })));
    }

    private sealed class Tokens(Guid id) : IAccountTokens
    {
        public Task<Guid?> UserId(string? token) => Task.FromResult<Guid?>(token == "mine" ? id : null);
    }

    [Test]
    public async Task ASeatTakesTheAccountsNameInEveryGame()
    {
        var store = new InMemoryProfileStore();
        var id = Guid.NewGuid();
        await store.Save(id, new Profile("Martin", new ProfileSettings()), default);
        var accounts = new SupabasePlayerAccounts(new Tokens(id), store, new InMemoryMatchStore(), NullLogger<SupabasePlayerAccounts>.Instance);
        var account = await accounts.Identify("mine");
        Assert.That(account!.Name, Is.EqualTo("Martin"));

        var (deals, announcements) = (new DealService(), new AnnouncementService());
        var belote = new RoomManager(deals, new BiddingService(deals), new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements), announcements, new DropCardsService(), new RuseScoringOptions());
        belote.CreateRoom("me", "Somebody else");
        Assert.That(belote.SetAccount("me", account).Players.Single().DisplayName, Is.EqualTo("Martin"));
        Assert.That(belote.SetAccount("me", account with { Name = "Later" }).Players.Single().DisplayName, Is.EqualTo("Martin"), "a new name waits for the next table");

        var poker = new PokerRooms(TimeProvider.System, new RoomLifecycleOptions());
        poker.Create("me", "Somebody else");
        poker.SetAccount("me", account);
        Assert.That(poker.Sync("me").Players.Single().Name, Is.EqualTo("Martin"));

        var santase = new SantaseRooms(TimeProvider.System, new RoomLifecycleOptions(), new ActionTimingOptions());
        santase.Create("me", "Somebody else");
        santase.SetAccount("me", account);
        Assert.That(santase.Sync("me").Players.Single().Name, Is.EqualTo("Martin"));
    }

    [Test]
    public async Task AnAccountWithoutANameGetsOneBeforeItSitsDown()
    {
        var store = new InMemoryProfileStore();
        var accounts = new SupabasePlayerAccounts(new Tokens(Guid.NewGuid()), store, new InMemoryMatchStore(), NullLogger<SupabasePlayerAccounts>.Instance);
        Assert.That((await accounts.Identify("mine"))!.Name, Does.Match(@"^Играч \d+$"));
    }
}
