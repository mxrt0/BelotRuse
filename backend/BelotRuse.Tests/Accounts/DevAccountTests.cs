using BelotRuse.Api.Accounts;
using BelotRuse.Api.Billing;
using BelotRuse.Api.Cups;
using BelotRuse.Api.Monitoring;
using NUnit.Framework;

namespace BelotRuse.Tests.Accounts;

public sealed class DevAccountTests
{
    [Test]
    public void ATestTokenCarriesTheNameAndTheSameNameIsTheSameAccount()
    {
        var token = DevAccountRules.Token("Ана");
        Assert.Multiple(() =>
        {
            Assert.That(token, Does.StartWith("dev."));
            Assert.That(token.All(character => character < 128), Is.True, "headers must stay ASCII");
            Assert.That(DevAccountRules.Read(token)?.Name, Is.EqualTo("Ана"));
            Assert.That(DevAccountRules.Read(token)?.Id, Is.EqualTo(DevAccountRules.IdFor("ана")), "names are case-insensitive");
            Assert.That(DevAccountRules.Read(DevAccountRules.Token(" Ана ")), Is.EqualTo(DevAccountRules.Read(token)));
            Assert.That(DevAccountRules.IdFor("Ана"), Is.Not.EqualTo(DevAccountRules.IdFor("Боян")));
        });
    }

    [TestCase(null)]
    [TestCase("")]
    [TestCase("eyJhbGciOiJFUzI1NiJ9.e30.sig")]
    [TestCase("dev.")]
    [TestCase("dev.!!!")]
    public void AnythingElseIsNotATestToken(string? token) => Assert.That(DevAccountRules.Read(token), Is.Null);

    [Test]
    public void LongNamesAndControlCharactersAreRefused()
    {
        Assert.Multiple(() =>
        {
            Assert.That(DevAccountRules.Read(DevAccountRules.Token(new string('а', DevAccountRules.MaxName + 1))), Is.Null);
            Assert.That(DevAccountRules.Read(DevAccountRules.Token("Ана\u0007")), Is.Null);
        });
    }

    [Test]
    public async Task TestTokensIdentifyAccounts()
    {
        Assert.Multiple(async () =>
        {
            Assert.That(await new DevTokens().UserId(DevAccountRules.Token("Ана")), Is.EqualTo(DevAccountRules.IdFor("Ана")));
            Assert.That(await new DevTokens().UserId("nonsense"), Is.Null);
        });
    }

    private static AccountsOptions Options(bool dev, string? supabase = null) => new()
    {
        SupabaseUrl = supabase,
        PublishableKey = supabase is null ? null : "key",
        ConnectionString = supabase is null ? null : "Host=db",
        DevAccounts = dev
    };

    [Test]
    public void TestAccountsNeverRunAlongsideSupabase()
    {
        var dev = Options(dev: true);
        var real = Options(dev: true, "https://abc.supabase.co");
        Assert.Multiple(() =>
        {
            Assert.That((dev.Dev, dev.Supabase, dev.Enabled), Is.EqualTo((true, false, true)));
            Assert.That((real.Dev, real.Supabase, real.Enabled), Is.EqualTo((false, true, true)), "Supabase wins");
            Assert.That(Options(dev: false).Enabled, Is.False);
            var config = AccountEndpoints.Config(dev).Value!;
            Assert.That((config.Accounts, config.SupabaseUrl, config.DevAccounts), Is.EqualTo((false, (string?)null, true)));
            Assert.That(AccountEndpoints.Config(real).Value!.DevAccounts, Is.False);
            Assert.That(SecurityHeaders.ContentSecurityPolicy("localhost", dev, new MonitoringOptions()), Does.Not.Contain("supabase"));
        });
    }

    [Test]
    public void ProductionRefusesTestAccounts()
    {
        Assert.Multiple(() =>
        {
            Assert.Throws<InvalidOperationException>(() => Options(dev: true).CheckEnvironment(production: true));
            Assert.DoesNotThrow(() => Options(dev: true).CheckEnvironment(production: false));
            Assert.DoesNotThrow(() => Options(dev: false).CheckEnvironment(production: true));
        });
    }

    [Test]
    public async Task ClearingTakesPremiumAwayAgain()
    {
        var store = new InMemoryPremiumStore();
        var id = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;
        store.AddPrize(id, new PrizeGrant(now, 30));
        Assert.That((await store.Status(id, default)).IsActive(now), Is.True);
        store.Clear(id);
        Assert.That((await store.Status(id, default)).IsActive(now), Is.False);
    }

    [Test]
    public void ADailySlotOpensACupEveryDay()
    {
        var schedule = new CupSchedule(new CupOptions
        {
            Schedule = [new CupSlot { Game = "belote", Daily = true, Start = "00:00", Minutes = 1439 }]
        });
        // A Tuesday and a Thursday, at noon in Sofia.
        var tuesday = new DateTimeOffset(2030, 1, 8, 10, 0, 0, TimeSpan.Zero);
        Assert.Multiple(() =>
        {
            Assert.That(schedule.Open("belote", tuesday)?.Id, Is.EqualTo("belote-2030-01-08"));
            Assert.That(schedule.Open("belote", tuesday.AddDays(2))?.Id, Is.EqualTo("belote-2030-01-10"));
            Assert.That(schedule.Find("belote-2030-01-09"), Is.Not.Null);
        });
    }
}
