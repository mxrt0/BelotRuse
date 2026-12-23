using System.Text;
using BelotRuse.Api.Accounts;
using BelotRuse.Api.Billing;
using BelotRuse.Api.Monitoring;
using BelotRuse.Api.Rooms;
using BelotRuse.Api.Santase;
using BelotRuse.Game.Announcements;
using BelotRuse.Game.Rules;
using BelotRuse.Game.Scoring;
using BelotRuse.Game.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;
using NUnit.Framework;

namespace BelotRuse.Tests.Billing;

public sealed class PremiumTests
{
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now = new(2030, 1, 6, 12, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private const string Secret = "pdl_ntfset_test_secret";
    private static readonly DateTimeOffset Now = new(2030, 1, 6, 12, 0, 0, TimeSpan.Zero);
    private static readonly BillingOptions Options = new()
    {
        Enabled = true, ClientToken = "test_token", WebhookSecret = Secret, ApiKey = "pdl_sdbx_key",
        MonthlyPriceId = "pri_month", YearlyPriceId = "pri_year"
    };

    private static byte[] Notification(string eventId, string type, DateTimeOffset occurred, string status, Guid? user,
        DateTimeOffset? periodEnds = null, string? scheduledCancel = null, string subscription = "sub_1") =>
        System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(new Dictionary<string, object?>
        {
            ["event_id"] = eventId, ["event_type"] = type, ["occurred_at"] = occurred, ["notification_id"] = "ntf_1",
            ["data"] = new Dictionary<string, object?>
            {
                ["id"] = subscription, ["status"] = status, ["customer_id"] = "ctm_1",
                ["custom_data"] = user is null ? null : new Dictionary<string, object?> { ["userId"] = user.ToString() },
                ["items"] = new[] { new Dictionary<string, object?> { ["price"] = new Dictionary<string, object?> { ["id"] = "pri_month" }, ["quantity"] = 1 } },
                ["current_billing_period"] = periodEnds is null ? null : new Dictionary<string, object?> { ["starts_at"] = occurred, ["ends_at"] = periodEnds },
                ["scheduled_change"] = scheduledCancel is null ? null
                    : new Dictionary<string, object?> { ["action"] = "cancel", ["effective_at"] = scheduledCancel, ["resume_at"] = null }
            }
        });

    // ---- Signatures ----

    [Test]
    public void ASignedBodyVerifiesAndAnyChangeOrOldTimestampFails()
    {
        var body = Notification("evt_1", "subscription.created", Now, "active", Guid.NewGuid(), Now.AddMonths(1));
        var header = PaddleSignature.Sign(body, Secret, Now);
        var tampered = body.ToArray();
        tampered[^3] ^= 1;
        Assert.Multiple(() =>
        {
            Assert.That(PaddleSignature.Verify(header, body, Secret, Now.AddMinutes(1)), Is.True);
            Assert.That(PaddleSignature.Verify(header, tampered, Secret, Now), Is.False, "tampered body");
            Assert.That(PaddleSignature.Verify(header, body, "another secret", Now), Is.False, "wrong secret");
            Assert.That(PaddleSignature.Verify(header, body, Secret, Now.AddMinutes(6)), Is.False, "replayed later");
            Assert.That(PaddleSignature.Verify(header, body, Secret, Now.AddMinutes(-6)), Is.False, "from the future");
            Assert.That(PaddleSignature.Verify(null, body, Secret, Now), Is.False);
            Assert.That(PaddleSignature.Verify("ts=abc;h1=00", body, Secret, Now), Is.False);
            Assert.That(PaddleSignature.Verify($"ts={long.MaxValue};h1=00", body, Secret, Now), Is.False, "a time no date can hold");
            Assert.That(PaddleSignature.Verify(header[..^2] + "zz", body, Secret, Now), Is.False, "not hexadecimal");
            Assert.That(PaddleSignature.Verify(header.Replace("h1=", "h1=zz"), body, Secret, Now), Is.False);
        });
    }

    [Test]
    public void AnyOfSeveralSignaturesMayMatchWhileSecretsRotate()
    {
        var body = Notification("evt_1", "subscription.created", Now, "active", Guid.NewGuid(), Now.AddMonths(1));
        var good = PaddleSignature.Sign(body, Secret, Now);
        var other = PaddleSignature.Sign(body, "old secret", Now).Split(';')[1];
        Assert.That(PaddleSignature.Verify($"{good.Split(';')[0]};{other};{good.Split(';')[1]}", body, Secret, Now), Is.True);
    }

    // ---- Events ----

    [Test]
    public void SubscriptionNotificationsAreReadAndOthersIgnored()
    {
        var user = Guid.NewGuid();
        var change = PaddleEvents.Parse(Notification("evt_1", "subscription.updated", Now, "active", user, Now.AddMonths(1), "2030-02-06T12:00:00Z"))!;
        Assert.Multiple(() =>
        {
            Assert.That(change.SubscriptionId, Is.EqualTo("sub_1"));
            Assert.That(change.UserId, Is.EqualTo(user));
            Assert.That(change.PriceId, Is.EqualTo("pri_month"));
            Assert.That(change.PeriodEndsAt, Is.EqualTo(Now.AddMonths(1)));
            Assert.That(change.CancelAt, Is.EqualTo(new DateTimeOffset(2030, 2, 6, 12, 0, 0, TimeSpan.Zero)));
            Assert.That(PaddleEvents.Parse(Encoding.UTF8.GetBytes("""{"event_id":"e","event_type":"transaction.completed","occurred_at":"2030-01-01T00:00:00Z","data":{}}""")), Is.Null);
            Assert.That(PaddleEvents.Parse(Encoding.UTF8.GetBytes("not json")), Is.Null);
            Assert.That(PaddleEvents.Parse(Notification("evt_2", "subscription.created", Now, "active", null))!.UserId, Is.Null);
        });
    }

    // ---- Rules ----

    [Test]
    public void PaidPeriodsCountWhileTheSubscriptionRunsOrRetries()
    {
        var ends = Now.AddMonths(1);
        Assert.Multiple(() =>
        {
            Assert.That(PremiumRules.PaidUntil(new SubscriptionState("active", ends, null)), Is.EqualTo(ends));
            Assert.That(PremiumRules.PaidUntil(new SubscriptionState("trialing", ends, null)), Is.EqualTo(ends));
            Assert.That(PremiumRules.PaidUntil(new SubscriptionState("past_due", ends, null)), Is.EqualTo(ends));
            Assert.That(PremiumRules.PaidUntil(new SubscriptionState("active", ends, ends)), Is.EqualTo(ends), "cancels at period end");
            Assert.That(PremiumRules.PaidUntil(new SubscriptionState("canceled", ends, null)), Is.Null);
            Assert.That(PremiumRules.PaidUntil(new SubscriptionState("paused", ends, null)), Is.Null);
        });
    }

    [Test]
    public void PrizeDaysQueueUpAndStartAfterAPaidPeriod()
    {
        var prizes = new[] { new PrizeGrant(Now, 30), new PrizeGrant(Now.AddDays(7), 7), new PrizeGrant(Now.AddDays(100), 7) };
        Assert.Multiple(() =>
        {
            // 30 days, then 7 more right after them, then a later 7 on their own.
            Assert.That(PremiumRules.PrizeUntil(prizes.Take(2), []), Is.EqualTo(Now.AddDays(37)));
            Assert.That(PremiumRules.PrizeUntil(prizes, []), Is.EqualTo(Now.AddDays(107)));
            Assert.That(PremiumRules.PrizeUntil(prizes.Take(1), [new PaidSpan(DateTimeOffset.MinValue, Now.AddDays(10))]), Is.EqualTo(Now.AddDays(40)));
            Assert.That(PremiumRules.PrizeUntil([], []), Is.Null);
        });
        var both = PremiumRules.Combine([new SubscriptionState("active", Now.AddDays(10), null)], prizes.Take(1));
        Assert.Multiple(() =>
        {
            Assert.That(both.Until, Is.EqualTo(Now.AddDays(40)));
            Assert.That(both.Subscribed, Is.True);
            Assert.That(both.IsActive(Now.AddDays(39)), Is.True);
            Assert.That(both.IsActive(Now.AddDays(40)), Is.False);
            Assert.That(PremiumRules.Combine([], []), Is.EqualTo(PremiumStatus.None));
        });
    }

    [Test]
    public void PaidTimePausesPrizeDaysWithoutBringingUsedOnesBack()
    {
        var month = new PaidSpan(Now.AddDays(100), Now.AddDays(130));
        var used = new PrizeGrant(Now, 30);
        var half = new PrizeGrant(Now.AddDays(90), 30);
        var during = new PrizeGrant(Now.AddDays(110), 7);
        Assert.Multiple(() =>
        {
            Assert.That(PremiumRules.PrizeUntil([used], [month]), Is.EqualTo(Now.AddDays(30)), "used up before the subscription");
            Assert.That(PremiumRules.PrizeUntil([half], [month]), Is.EqualTo(Now.AddDays(150)), "ten days before it, twenty after");
            Assert.That(PremiumRules.PrizeUntil([during], [month]), Is.EqualTo(Now.AddDays(137)), "won while it ran");
        });
    }

    [Test]
    public async Task APrizeWonDuringAPaidPeriodStillCountsAfterItIsCancelled()
    {
        var store = new InMemoryPremiumStore();
        var user = Guid.NewGuid();
        await store.Apply(new SubscriptionEvent("evt_1", "subscription.created", Now, "sub_1", "ctm_1", "active", user, "pri_month",
            Now.AddDays(30), null, Now), default);
        store.AddPrize(user, new PrizeGrant(Now.AddDays(10), 7));
        await store.Apply(new SubscriptionEvent("evt_2", "subscription.canceled", Now.AddDays(30), "sub_1", "ctm_1", "canceled", user, "pri_month",
            null, null, Now, Now.AddDays(30)), default);
        Assert.That((await store.Status(user, default)).Until, Is.EqualTo(Now.AddDays(37)));
    }

    // ---- Webhook ----

    private static async Task<IResult> Deliver(IPremiumStore store, byte[] body, DateTimeOffset? signedAt = null) =>
        await BillingEndpoints.Webhook(PaddleSignature.Sign(body, Secret, signedAt ?? Now), body, Options, store, Now, NullLogger.Instance, default);

    private static int Status(IResult result) => ((IStatusCodeHttpResult)result).StatusCode!.Value;

    [Test]
    public async Task TheWebhookTurnsPremiumOnAndOffInOrderAndOnlyOnce()
    {
        var store = new InMemoryPremiumStore();
        var user = Guid.NewGuid();
        var created = Notification("evt_1", "subscription.created", Now, "active", user, Now.AddMonths(1));
        Assert.That(Status(await Deliver(store, created)), Is.EqualTo(200));
        Assert.That((await store.Status(user, default)).IsActive(Now), Is.True);
        Assert.That(await store.HasBillingSubscription(user, default), Is.True);

        // Cancelling in the portal keeps premium to the end of the paid month; the account may then be deleted.
        await Deliver(store, Notification("evt_2", "subscription.updated", Now.AddDays(3), "active", user, Now.AddMonths(1), $"{Now.AddMonths(1):O}"));
        var cancelling = await store.Status(user, default);
        Assert.Multiple(async () =>
        {
            Assert.That(cancelling.Until, Is.EqualTo(Now.AddMonths(1)));
            Assert.That(cancelling.CancelsAtPeriodEnd, Is.True);
            Assert.That(await store.HasBillingSubscription(user, default), Is.False);
        });

        // A late copy of the first notification, and the same event again, change nothing.
        Assert.That(Status(await Deliver(store, Notification("evt_0", "subscription.created", Now.AddMinutes(-1), "active", user, Now.AddMonths(1)))), Is.EqualTo(200));
        Assert.That(await store.Apply(PaddleEvents.Parse(created)!, default), Is.False);
        Assert.That((await store.Status(user, default)).CancelsAtPeriodEnd, Is.True);

        await Deliver(store, Notification("evt_3", "subscription.canceled", Now.AddMonths(1), "canceled", user, null));
        Assert.That((await store.Status(user, default)).IsActive(Now), Is.False);
    }

    [Test]
    public async Task UnsignedOrForgedNotificationsAreRefused()
    {
        var store = new InMemoryPremiumStore();
        var user = Guid.NewGuid();
        var body = Notification("evt_1", "subscription.created", Now, "active", user, Now.AddMonths(1));
        var unsigned = await BillingEndpoints.Webhook(null, body, Options, store, Now, NullLogger.Instance, default);
        var stale = await Deliver(store, body, Now.AddMinutes(-10));
        Assert.Multiple(async () =>
        {
            Assert.That(Status(unsigned), Is.EqualTo(401));
            Assert.That(Status(stale), Is.EqualTo(401));
            Assert.That((await store.Status(user, default)).Until, Is.Null);
        });
    }

    [Test]
    public async Task ANotificationForAnUnknownAccountIsAnsweredButStoresNothing()
    {
        var store = new InMemoryPremiumStore { KnownUsers = { Guid.NewGuid() } };
        var stranger = Guid.NewGuid();
        Assert.That(Status(await Deliver(store, Notification("evt_1", "subscription.created", Now, "active", stranger, Now.AddMonths(1)))), Is.EqualTo(200));
        Assert.That(await store.Customer(stranger, default), Is.Null);
    }

    [Test]
    public async Task TheBillingViewIsOffWithoutEveryKeyButStillShowsPrizePremium()
    {
        var store = new InMemoryPremiumStore();
        var user = Guid.NewGuid();
        store.AddPrize(user, new PrizeGrant(Now.AddDays(-1), 7));
        var off = await BillingEndpoints.View(user, store, new BillingOptions { Enabled = true, ClientToken = "test_x" }, Now, default);
        var on = await BillingEndpoints.View(user, store, Options, Now, default);
        var noAccounts = await BillingEndpoints.View(null, null, Options, Now, default);
        Assert.Multiple(() =>
        {
            Assert.That(noAccounts.Enabled, Is.False, "premium needs accounts");
            Assert.That(noAccounts.ClientToken, Is.Null);
            Assert.That(off.Enabled, Is.False);
            Assert.That(off.ClientToken, Is.Null);
            Assert.That(off.UserId, Is.Null);
            Assert.That(off.Premium!.Active, Is.True);
            Assert.That(off.Premium.Subscribed, Is.False);
            Assert.That(on.Enabled, Is.True);
            Assert.That(on.Environment, Is.EqualTo("sandbox"));
            Assert.That(on.UserId, Is.EqualTo(user));
        });
    }

    [Test]
    public void TheContentPolicyAllowsPaddleOnlyWhenBillingIsReady()
    {
        var accounts = new AccountsOptions();
        var monitoring = new MonitoringOptions();
        var off = SecurityHeaders.ContentSecurityPolicy("h", accounts, monitoring, new BillingOptions());
        var on = SecurityHeaders.ContentSecurityPolicy("h", accounts, monitoring, Options);
        Assert.Multiple(() =>
        {
            Assert.That(off, Does.Not.Contain("paddle"));
            Assert.That(on, Does.Contain("script-src 'self' https://cdn.paddle.com;"));
            Assert.That(on, Does.Contain("frame-src https://sandbox-buy.paddle.com;"));
            Assert.That(on, Does.Contain("style-src 'self' 'unsafe-inline' https://sandbox-cdn.paddle.com;"));
            Assert.That(on, Does.Contain("https://*.paddle.com"));
        });
    }

    // ---- Seats and reactions ----

    [Test]
    public void PremiumReactionsNeedAPremiumSeatAndThePremiumFrameIsPublic()
    {
        var clock = new Clock();
        var deals = new DealService();
        var announcements = new AnnouncementService();
        var rooms = new RoomManager(deals, new BiddingService(deals), new TrickService(new PlayRules(), announcements),
            new ScoringService(new RuseScoringRules(), announcements), announcements, new DropCardsService(), new RuseScoringOptions(), clock);
        var code = rooms.CreateRoom("North", "North").Code;
        foreach (var seat in new[] { "West", "South", "East" }) rooms.JoinRoom(seat, code, seat);
        rooms.SetAccount("West", new PlayerAccount(Guid.NewGuid(), null) { PremiumUntil = clock.Now.AddDays(1) });
        rooms.SetAccount("East", new PlayerAccount(Guid.NewGuid(), null) { PremiumUntil = clock.Now.AddDays(-1) });
        rooms.StartGame("North");

        Assert.Multiple(() =>
        {
            Assert.That(rooms.SendReaction("West", "Crown").Reaction, Is.EqualTo("Crown"));
            Assert.That(Assert.Throws<InvalidOperationException>(() => rooms.SendReaction("East", "Fire"))!.Message, Is.EqualTo(TableReactions.PremiumOnly));
            Assert.Throws<InvalidOperationException>(() => rooms.SendReaction("North", "Rocket"));
            Assert.That(rooms.SendReaction("East", "Smile").Reaction, Is.EqualTo("Smile"));
            var players = rooms.SyncRoom("South").Room.Players;
            Assert.That(players.Single(player => player.Seat == "West").IsPremium, Is.True);
            Assert.That(players.Where(player => player.Seat != "West").Select(player => player.IsPremium), Is.All.False);
        });

        // Premium ends with its date, even mid-game.
        clock.Now = clock.Now.AddDays(2);
        Assert.That(rooms.SyncRoom("South").Room.Players.Single(player => player.Seat == "West").IsPremium, Is.False);
    }

    [Test]
    public void SantasePremiumSeatsMaySendThePackAndOthersMayNot()
    {
        var clock = new Clock();
        var rooms = new SantaseRooms(clock, new RoomLifecycleOptions(), new ActionTimingOptions());
        var host = rooms.Create("host", "Host");
        rooms.Join("guest", host.Snapshot.Code, "Guest");
        rooms.SetAccount("host", new PlayerAccount(Guid.NewGuid(), null) { PremiumUntil = clock.Now.AddDays(1) });
        rooms.Start("host");
        Assert.Multiple(() =>
        {
            Assert.That(rooms.SendReaction("host", "Heart").Reaction.Reaction, Is.EqualTo("Heart"));
            Assert.Throws<InvalidOperationException>(() => rooms.SendReaction("guest", "Heart"));
            Assert.That(rooms.Sync("guest").Players.Single(player => player.Seat == host.Snapshot.YourSeat).IsPremium, Is.True);
        });
    }

    [Test]
    public void ThePremiumPackIsPartOfTheAllowList()
    {
        Assert.That(TableReactions.Premium.All(TableReactions.Allowed.Contains), Is.True);
    }

    [Test]
    public void TheMigrationKeepsSubscriptionsWithTheAccountAndSecuresBothTables()
    {
        var sql = DatabaseMigrator.Embedded().Single(migration => migration.Id == "010_premium").Sql;
        Assert.Multiple(() =>
        {
            Assert.That(sql, Does.Contain("references auth.users (id) on delete cascade"));
            Assert.That(sql, Does.Contain("alter table public.subscriptions enable row level security"));
            Assert.That(sql, Does.Contain("alter table public.billing_events enable row level security"));
        });
    }
}
