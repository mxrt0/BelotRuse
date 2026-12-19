using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using BelotRuse.Api.Accounts;

namespace BelotRuse.Api.Billing;

public sealed record PremiumView(DateTimeOffset? Until, bool Active, bool Subscribed, bool CancelsAtPeriodEnd, DateTimeOffset? PrizeUntil);

/// <summary>What the premium page needs. Prices are read from Paddle in the browser, so they include the buyer's VAT.</summary>
public sealed record BillingView(bool Enabled, string? Environment, string? ClientToken, string? MonthlyPriceId, string? YearlyPriceId,
    PremiumView? Premium, Guid? UserId);

public sealed record PortalView(string Url);

public static class BillingEndpoints
{
    public const int MaxWebhookBytes = 256 * 1024;

    public static void MapBilling(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/billing", async (ClaimsPrincipal user, IServiceProvider services, BillingOptions options, TimeProvider time, CancellationToken cancel) =>
            Results.Ok(await View(AccountEndpoints.UserId(user), services.GetService<IPremiumStore>(), options, time.GetUtcNow(), cancel)));

        app.MapPost("/api/billing/paddle", async (HttpRequest request, IServiceProvider services, BillingOptions options, TimeProvider time,
            ILoggerFactory logs, CancellationToken cancel) =>
        {
            if (!options.Ready || services.GetService<IPremiumStore>() is not { } store) return Results.NotFound();
            var body = await ReadLimited(request, MaxWebhookBytes, cancel);
            if (body is null) return Results.StatusCode(StatusCodes.Status413PayloadTooLarge);
            return await Webhook(request.Headers["Paddle-Signature"], body, options, store, time.GetUtcNow(), logs.CreateLogger("Billing"), cancel);
        });

        app.MapPost("/api/billing/portal", async (ClaimsPrincipal user, IServiceProvider services, BillingOptions options,
            IHttpClientFactory http, ILoggerFactory logs, CancellationToken cancel) =>
        {
            if (AccountEndpoints.UserId(user) is not { } id) return Results.Unauthorized();
            if (!options.Ready || services.GetService<IPremiumStore>() is not { } store) return Results.NotFound();
            if (await store.Customer(id, cancel) is not { } customer) return Results.NotFound();
            var url = await PortalUrl(http.CreateClient("paddle"), options, customer.CustomerId, customer.SubscriptionId, logs.CreateLogger("Billing"), cancel);
            return url is null ? Results.StatusCode(StatusCodes.Status502BadGateway) : Results.Ok(new PortalView(url));
        });
    }

    public static async Task<BillingView> View(Guid? userId, IPremiumStore? store, BillingOptions options, DateTimeOffset now, CancellationToken cancel)
    {
        PremiumView? premium = null;
        if (userId is { } id && store is not null)
        {
            var status = await store.Status(id, cancel);
            premium = new PremiumView(status.Until, status.IsActive(now), status.Subscribed, status.CancelsAtPeriodEnd, status.PrizeUntil);
        }
        // Selling needs accounts too: premium belongs to an account.
        return options.Ready && store is not null
            ? new BillingView(true, options.IsProduction ? "production" : "sandbox", options.ClientToken, options.MonthlyPriceId, options.YearlyPriceId,
                premium, userId)
            : new BillingView(false, null, null, null, null, premium, null);
    }

    /// <summary>A signed notification is always answered 200, even when it changes nothing, so Paddle doesn't keep resending it.</summary>
    public static async Task<IResult> Webhook(string? signature, byte[] body, BillingOptions options, IPremiumStore store, DateTimeOffset now,
        ILogger logger, CancellationToken cancel)
    {
        if (!PaddleSignature.Verify(signature, body, options.WebhookSecret!, now)) return Results.Unauthorized();
        if (PaddleEvents.Parse(body) is not { } change) return Results.Ok();
        if (!await store.Apply(change, cancel))
            logger.LogInformation("Paddle {Event} for {Subscription} changed nothing.", change.EventType, change.SubscriptionId);
        return Results.Ok();
    }

    /// <summary>Opens a Paddle customer portal session (cancel, change plan, update the card, invoices).</summary>
    private static async Task<string?> PortalUrl(HttpClient client, BillingOptions options, string customerId, string subscriptionId,
        ILogger logger, CancellationToken cancel)
    {
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, $"{options.ApiBase}/customers/{Uri.EscapeDataString(customerId)}/portal-sessions")
            {
                Content = new StringContent(JsonSerializer.Serialize(new { subscription_ids = new[] { subscriptionId } }), Encoding.UTF8, "application/json")
            };
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", options.ApiKey);
            using var response = await client.SendAsync(request, cancel);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("Paddle portal session failed with {Status}.", (int)response.StatusCode);
                return null;
            }
            using var document = JsonDocument.Parse(await response.Content.ReadAsStreamAsync(cancel));
            var url = document.RootElement.GetProperty("data").GetProperty("urls").GetProperty("general").GetProperty("overview").GetString();
            return Uri.TryCreate(url, UriKind.Absolute, out var parsed) && parsed.Scheme == Uri.UriSchemeHttps ? url : null;
        }
        catch (Exception error) when (error is HttpRequestException or JsonException or KeyNotFoundException or InvalidOperationException or TaskCanceledException)
        {
            logger.LogWarning(error, "Could not open the Paddle customer portal.");
            return null;
        }
    }

    private static async Task<byte[]?> ReadLimited(HttpRequest request, int limit, CancellationToken cancel)
    {
        if (request.ContentLength > limit) return null;
        using var buffer = new MemoryStream();
        var chunk = new byte[16 * 1024];
        int read;
        while ((read = await request.Body.ReadAsync(chunk, cancel)) > 0)
        {
            buffer.Write(chunk, 0, read);
            if (buffer.Length > limit) return null;
        }
        return buffer.ToArray();
    }
}
