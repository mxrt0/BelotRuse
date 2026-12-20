using BelotRuse.Api.Accounts;
using NUnit.Framework;

namespace BelotRuse.Tests.Moderation;

public sealed class ReportTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 1, 12, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private static readonly CancellationToken None = CancellationToken.None;

    [Test]
    public async Task AReportIsSavedOncePerPersonPerDay()
    {
        var clock = new Clock();
        var store = new InMemoryReportStore(clock);
        Guid ana = Guid.NewGuid(), boris = Guid.NewGuid();

        Assert.That(await store.Add(ana, boris, "belote", "abuse", None), Is.EqualTo(ReportResult.Saved));
        Assert.That(await store.Add(ana, boris, "belote", "spam", None), Is.EqualTo(ReportResult.AlreadyReported));
        clock.Now = clock.Now.AddDays(1).AddMinutes(1);
        Assert.That(await store.Add(ana, boris, "santase", "name", None), Is.EqualTo(ReportResult.Saved));
        Assert.That(store.Reports, Has.Count.EqualTo(2));
    }

    [Test]
    public async Task OnePlayerCanMakeOnlyTenReportsADay()
    {
        var clock = new Clock();
        var store = new InMemoryReportStore(clock);
        var reporter = Guid.NewGuid();
        for (var index = 0; index < ReportRules.DailyLimit; index++)
            Assert.That(await store.Add(reporter, Guid.NewGuid(), "belote", "abuse", None), Is.EqualTo(ReportResult.Saved));

        Assert.That(await store.Add(reporter, Guid.NewGuid(), "belote", "abuse", None), Is.EqualTo(ReportResult.LimitReached));
        clock.Now = clock.Now.AddDays(1).AddMinutes(1);
        Assert.That(await store.Add(reporter, Guid.NewGuid(), "belote", "abuse", None), Is.EqualTo(ReportResult.Saved));
    }

    [Test]
    public async Task TheReporterSeesTheirReportsButNotWhoTheyWereAbout()
    {
        var clock = new Clock();
        var store = new InMemoryReportStore(clock);
        Guid ana = Guid.NewGuid(), boris = Guid.NewGuid(), vera = Guid.NewGuid();
        await store.Add(ana, boris, "belote", "abuse", None);
        clock.Now = clock.Now.AddHours(1);
        await store.Add(ana, vera, "santase", "spam", None);
        await store.Add(boris, ana, "belote", "name", None);

        var made = await store.Made(ana, None);
        Assert.That(made.Select(report => (report.Game, report.Reason)), Is.EqualTo(new[] { ("santase", "spam"), ("belote", "abuse") }));
    }

    [Test]
    public void OnlyKnownReasonsAreAccepted()
    {
        Assert.Multiple(() =>
        {
            foreach (var reason in new[] { "abuse", "name", "spam", "cheating", "chat" })
                Assert.That(() => ReportRules.Validate(reason), Throws.Nothing);
            Assert.That(() => ReportRules.Validate("other"), Throws.ArgumentException);
            Assert.That(() => ReportRules.Validate("ABUSE"), Throws.ArgumentException);
        });
    }

    [Test]
    public void ChatReportsAreAllowedByALaterMigration()
    {
        var sql = DatabaseMigrator.Embedded().Single(migration => migration.Id == "012_chat_reports").Sql;
        Assert.That(sql, Does.Contain("reason in ('abuse', 'name', 'spam', 'cheating', 'chat')"));
    }

    [Test]
    public void TheMigrationCascadesAndLimitsReasons()
    {
        var sql = DatabaseMigrator.Embedded().Single(migration => migration.Id == "008_reports").Sql;
        Assert.Multiple(() =>
        {
            Assert.That(sql.Split("references auth.users (id) on delete cascade").Length - 1, Is.EqualTo(2));
            Assert.That(sql, Does.Contain("reason in ('abuse', 'name', 'spam', 'cheating')"));
            Assert.That(sql, Does.Contain("enable row level security"));
        });
    }
}
