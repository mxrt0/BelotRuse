using System.Collections.Concurrent;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.SignalR;

namespace BelotRuse.Api.Hubs;

public sealed class HubTrafficFilter : IHubFilter, IDisposable
{
    private readonly ConcurrentDictionary<string, Lazy<TokenBucketRateLimiter>> _connections = new();

    public async ValueTask<object?> InvokeMethodAsync(HubInvocationContext context,
        Func<HubInvocationContext, ValueTask<object?>> next)
    {
        // Leaving must remain possible even when a client has exhausted its budget.
        if (context.HubMethodName == nameof(BelotHub.LeaveRoom)) return await next(context);
        var limiter = _connections.GetOrAdd(context.Context.ConnectionId, _ => new Lazy<TokenBucketRateLimiter>(() =>
            new TokenBucketRateLimiter(new TokenBucketRateLimiterOptions
            {
                TokenLimit = 240,
                TokensPerPeriod = 240,
                ReplenishmentPeriod = TimeSpan.FromMinutes(1),
                AutoReplenishment = true,
                QueueLimit = 0
            })));
        using var lease = limiter.Value.AttemptAcquire();
        if (!lease.IsAcquired)
            throw new HubException("Too many requests. Please wait before trying again.");
        return await next(context);
    }

    public async Task OnDisconnectedAsync(HubLifetimeContext context, Exception? exception,
        Func<HubLifetimeContext, Exception?, Task> next)
    {
        try { await next(context, exception); }
        finally
        {
            if (_connections.TryRemove(context.Context.ConnectionId, out var limiter) && limiter.IsValueCreated)
                limiter.Value.Dispose();
        }
    }

    public void Dispose()
    {
        foreach (var limiter in _connections.Values)
            if (limiter.IsValueCreated) limiter.Value.Dispose();
        _connections.Clear();
    }
}
