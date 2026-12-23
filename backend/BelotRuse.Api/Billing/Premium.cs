namespace BelotRuse.Api.Billing;

/// <summary>A player's premium: until when, and whether a paid subscription is behind it.</summary>
public sealed record PremiumStatus(DateTimeOffset? Until, bool Subscribed, DateTimeOffset? PaidUntil, DateTimeOffset? PrizeUntil, bool CancelsAtPeriodEnd)
{
    public static readonly PremiumStatus None = new(null, false, null, null, false);

    public bool IsActive(DateTimeOffset now) => Until > now;
}

/// <summary>A stored subscription, as the premium rules need it.
/// StartedAt and EndedAt bound the paid time; EndedAt is set once it is cancelled or paused.</summary>
public sealed record SubscriptionState(string Status, DateTimeOffset? PeriodEndsAt, DateTimeOffset? CancelAt,
    DateTimeOffset? StartedAt = null, DateTimeOffset? EndedAt = null);

/// <summary>A stretch of paid time.</summary>
public sealed record PaidSpan(DateTimeOffset Start, DateTimeOffset End);

/// <summary>A cup prize: premium days, counted from when they were awarded.</summary>
public sealed record PrizeGrant(DateTimeOffset AwardedAt, int Days);

public static class PremiumRules
{
    /// <summary>The paid period a subscription covers. Active, trialing and past-due (Paddle is still retrying) keep it.</summary>
    public static DateTimeOffset? PaidUntil(SubscriptionState subscription) => subscription.Status switch
    {
        "active" or "trialing" or "past_due" => subscription.CancelAt is { } cancel && cancel < subscription.PeriodEndsAt
            ? cancel : subscription.PeriodEndsAt,
        _ => null
    };

    /// <summary>The paid time a subscription has covered or will cover, including one that has since ended.</summary>
    public static PaidSpan? Span(SubscriptionState subscription)
    {
        var start = subscription.StartedAt ?? DateTimeOffset.MinValue;
        return (PaidUntil(subscription) ?? subscription.EndedAt) is { } end && end > start ? new PaidSpan(start, end) : null;
    }

    /// <summary>
    /// Prize days run one after another from when they are won, and only while no paid period does:
    /// paid time pauses them, so no day is lost and no used day comes back.
    /// </summary>
    public static DateTimeOffset? PrizeUntil(IEnumerable<PrizeGrant> prizes, IReadOnlyCollection<PaidSpan> paid)
    {
        DateTimeOffset? end = null;
        foreach (var prize in prizes.Where(prize => prize.Days > 0).OrderBy(prize => prize.AwardedAt))
        {
            var at = end > prize.AwardedAt ? end.Value : prize.AwardedAt;
            var left = TimeSpan.FromDays(prize.Days);
            while (true)
            {
                if (paid.FirstOrDefault(span => span.Start <= at && at < span.End) is { } running) { at = running.End; continue; }
                var next = paid.Where(span => span.Start > at).MinBy(span => span.Start);
                if (next is null || at + left <= next.Start) break;
                left -= next.Start - at;
                at = next.Start;
            }
            end = at + left;
        }
        return end;
    }

    public static PremiumStatus Combine(IReadOnlyCollection<SubscriptionState> subscriptions, IEnumerable<PrizeGrant> prizes)
    {
        var paid = subscriptions.Select(subscription => (Subscription: subscription, Until: PaidUntil(subscription)))
            .Where(item => item.Until is not null).OrderByDescending(item => item.Until).FirstOrDefault();
        var prize = PrizeUntil(prizes, subscriptions.Select(Span).OfType<PaidSpan>().ToArray());
        DateTimeOffset? until = paid.Until is null ? prize : prize is null ? paid.Until : new[] { paid.Until.Value, prize.Value }.Max();
        return new PremiumStatus(until, paid.Until is not null, paid.Until, prize, paid.Subscription?.CancelAt is not null);
    }
}

public interface IPremiumStore
{
    Task<PremiumStatus> Status(Guid userId, CancellationToken cancellation);

    /// <summary>Stores a subscription notification. False when it was seen before, is older than one already stored,
    /// or names no account we know; all of those are answered 200 so Paddle stops sending them.</summary>
    Task<bool> Apply(SubscriptionEvent change, CancellationToken cancellation);

    /// <summary>The player's Paddle customer, for the customer portal.</summary>
    Task<(string CustomerId, string SubscriptionId)?> Customer(Guid userId, CancellationToken cancellation);

    /// <summary>True while a subscription would keep charging, so the account can't simply be deleted.</summary>
    Task<bool> HasBillingSubscription(Guid userId, CancellationToken cancellation);
}

/// <summary>For tests: subscriptions and prizes in memory.</summary>
public sealed class InMemoryPremiumStore : IPremiumStore
{
    private sealed record Row(Guid UserId, string CustomerId, string Status, DateTimeOffset? PeriodEndsAt, DateTimeOffset? CancelAt, DateTimeOffset LastEventAt,
        DateTimeOffset? StartedAt, DateTimeOffset? EndedAt);

    private readonly Lock _lock = new();
    private readonly HashSet<string> _events = [];
    private readonly Dictionary<string, Row> _subscriptions = [];
    private readonly List<(Guid UserId, PrizeGrant Prize)> _prizes = [];

    /// <summary>Accounts a notification may name; empty means any.</summary>
    public HashSet<Guid> KnownUsers { get; } = [];

    /// <summary>Forgets a player's prizes and subscriptions (test accounts take premium away with this).</summary>
    public void Clear(Guid userId)
    {
        lock (_lock)
        {
            _prizes.RemoveAll(prize => prize.UserId == userId);
            foreach (var key in _subscriptions.Where(row => row.Value.UserId == userId).Select(row => row.Key).ToArray()) _subscriptions.Remove(key);
        }
    }

    public void AddPrize(Guid userId, PrizeGrant prize)
    {
        lock (_lock) _prizes.Add((userId, prize));
    }

    public Task<PremiumStatus> Status(Guid userId, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult(PremiumRules.Combine(
                _subscriptions.Values.Where(row => row.UserId == userId).Select(row => new SubscriptionState(row.Status, row.PeriodEndsAt, row.CancelAt, row.StartedAt, row.EndedAt)).ToArray(),
                _prizes.Where(prize => prize.UserId == userId).Select(prize => prize.Prize)));
    }

    public Task<bool> Apply(SubscriptionEvent change, CancellationToken cancellation)
    {
        lock (_lock)
        {
            if (!_events.Add(change.EventId)) return Task.FromResult(false);
            var existing = _subscriptions.GetValueOrDefault(change.SubscriptionId);
            if (existing is not null && existing.LastEventAt >= change.OccurredAt) return Task.FromResult(false);
            var user = existing?.UserId ?? change.UserId;
            if (user is not { } id || KnownUsers.Count > 0 && !KnownUsers.Contains(id)) return Task.FromResult(false);
            _subscriptions[change.SubscriptionId] = new Row(id, change.CustomerId, change.Status, change.PeriodEndsAt, change.CancelAt, change.OccurredAt,
                change.StartedAt ?? existing?.StartedAt, change.EndedAt is null ? null : existing?.EndedAt ?? change.EndedAt);
            return Task.FromResult(true);
        }
    }

    public Task<(string CustomerId, string SubscriptionId)?> Customer(Guid userId, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult(_subscriptions.Where(row => row.Value.UserId == userId)
                .OrderByDescending(row => row.Value.LastEventAt)
                .Select(row => ((string, string)?)(row.Value.CustomerId, row.Key)).FirstOrDefault());
    }

    public Task<bool> HasBillingSubscription(Guid userId, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult(_subscriptions.Values.Any(row => row.UserId == userId && BillsAgain(row.Status, row.CancelAt)));
    }

    /// <summary>A subscription that will charge again: running or paused, and not set to cancel.</summary>
    public static bool BillsAgain(string status, DateTimeOffset? cancelAt) =>
        status is "active" or "trialing" or "past_due" or "paused" && cancelAt is null;
}
