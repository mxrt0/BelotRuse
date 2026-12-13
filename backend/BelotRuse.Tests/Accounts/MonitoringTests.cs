using BelotRuse.Api.Accounts;
using BelotRuse.Api.Monitoring;
using Microsoft.Extensions.Configuration;
using NUnit.Framework;

namespace BelotRuse.Tests.Accounts;

public sealed class MonitoringTests
{
    private const string Dsn = "https://abc123@o456.ingest.de.sentry.io/789";

    private static MonitoringOptions Options(params (string Key, string Value)[] settings) =>
        MonitoringOptions.From(new ConfigurationBuilder()
            .AddInMemoryCollection(settings.ToDictionary(setting => setting.Key, setting => (string?)setting.Value)).Build());

    private static readonly AccountsOptions NoAccounts = new();

    [Test]
    public void WithoutSettingsNothingIsReportedAndThePolicyIsUnchanged()
    {
        var off = Options();
        var config = AccountEndpoints.Config(NoAccounts, off).Value!;
        Assert.Multiple(() =>
        {
            Assert.That(off.ServerErrors, Is.False);
            Assert.That(off.Analytics, Is.False);
            Assert.That(config, Is.EqualTo(new ClientConfig(false, null, null)));
            Assert.That(SecurityHeaders.ContentSecurityPolicy("example.com", NoAccounts, off), Is.EqualTo(
                "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
                "img-src 'self' data:; connect-src 'self' ws://example.com wss://example.com; " +
                "base-uri 'self'; object-src 'none'; frame-ancestors 'none'"));
        });
    }

    [Test]
    public void ConfiguredServicesAreSharedWithTheBrowserAndAllowedByThePolicy()
    {
        var on = Options(("Sentry:Dsn", Dsn), ("Analytics:UmamiWebsiteId", "site-1"));
        var config = AccountEndpoints.Config(NoAccounts, on).Value!;
        var policy = SecurityHeaders.ContentSecurityPolicy("example.com", NoAccounts, on);
        Assert.Multiple(() =>
        {
            Assert.That(on.ServerErrors, Is.True);
            Assert.That(config.SentryDsn, Is.EqualTo(Dsn));
            Assert.That(config.UmamiWebsiteId, Is.EqualTo("site-1"));
            Assert.That(config.UmamiScriptUrl, Is.EqualTo("https://cloud.umami.is/script.js"));
            Assert.That(policy, Does.Contain("script-src 'self' https://cloud.umami.is;"));
            Assert.That(policy, Does.Contain("wss://example.com https://o456.ingest.de.sentry.io https://cloud.umami.is https://api-gateway.umami.dev;"));
            Assert.That(policy, Does.Not.Contain("abc123"));
        });
    }

    [Test]
    public void ABrowserDsnReplacesTheServerOneInTheBrowser()
    {
        var on = Options(("Sentry:Dsn", Dsn), ("Sentry:BrowserDsn", "https://key@o9.ingest.sentry.io/1"));
        Assert.Multiple(() =>
        {
            Assert.That(on.BrowserDsn, Is.EqualTo("https://key@o9.ingest.sentry.io/1"));
            Assert.That(SecurityHeaders.ContentSecurityPolicy("h", NoAccounts, on), Does.Contain("https://o9.ingest.sentry.io;"));
        });
    }

    [TestCase("http://abc@o1.ingest.sentry.io/2")]
    [TestCase("not a dsn")]
    [TestCase("   ")]
    public void AnUnusableDsnLeavesErrorReportsOff(string dsn)
    {
        var options = Options(("Sentry:Dsn", dsn));
        Assert.Multiple(() =>
        {
            Assert.That(options.ServerErrors, Is.False);
            Assert.That(options.BrowserDsn, Is.Null);
        });
    }
}
