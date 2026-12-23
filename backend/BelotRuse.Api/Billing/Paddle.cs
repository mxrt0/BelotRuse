using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace BelotRuse.Api.Billing;

/// <summary>
/// The "Billing" configuration section. Premium is sold through Paddle (merchant of record: it handles EU VAT,
/// invoices and refunds). Everything stays off until Billing:Enabled and every key is set.
/// </summary>
public sealed class BillingOptions
{
    public bool Enabled { get; init; }
    /// <summary>"sandbox" while testing, "production" when live.</summary>
    public string Environment { get; init; } = "sandbox";
    /// <summary>Paddle's client-side token (test_… or live_…); safe to send to browsers.</summary>
    public string? ClientToken { get; init; }
    /// <summary>The notification destination's secret key, for checking webhook signatures.</summary>
    public string? WebhookSecret { get; init; }
    /// <summary>A server API key, used only to open the customer portal.</summary>
    public string? ApiKey { get; init; }
    public string? MonthlyPriceId { get; init; }
    public string? YearlyPriceId { get; init; }

    public bool IsProduction => string.Equals(Environment, "production", StringComparison.OrdinalIgnoreCase);

    public bool Ready => Enabled && new[] { ClientToken, WebhookSecret, ApiKey, MonthlyPriceId, YearlyPriceId }.All(value => !string.IsNullOrWhiteSpace(value));

    public string ApiBase => IsProduction ? "https://api.paddle.com" : "https://sandbox-api.paddle.com";

    // Paddle.js and its checkout overlay, for the page's Content-Security-Policy.
    public IReadOnlyList<string> ScriptOrigins => Ready ? ["https://cdn.paddle.com"] : [];
    /// <summary>Where Paddle.js takes its overlay's styles and images from; the sandbox has its own host.</summary>
    public IReadOnlyList<string> AssetOrigins => Ready ? [IsProduction ? "https://cdn.paddle.com" : "https://sandbox-cdn.paddle.com"] : [];
    public IReadOnlyList<string> FrameOrigins => Ready ? [IsProduction ? "https://buy.paddle.com" : "https://sandbox-buy.paddle.com"] : [];
    public IReadOnlyList<string> ConnectOrigins => Ready ? ["https://*.paddle.com"] : [];
}

/// <summary>Checks the Paddle-Signature header: "ts=…;h1=…", an HMAC-SHA256 of "ts:body" with the webhook secret.</summary>
public static class PaddleSignature
{
    /// <summary>Older notifications are refused, so a captured one can't be replayed later.</summary>
    public static readonly TimeSpan Tolerance = TimeSpan.FromMinutes(5);

    public static bool Verify(string? header, byte[] body, string secret, DateTimeOffset now)
    {
        if (string.IsNullOrEmpty(header) || string.IsNullOrEmpty(secret)) return false;
        string? timestamp = null;
        var signatures = new List<string>();
        foreach (var part in header.Split(';', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries))
        {
            var equals = part.IndexOf('=');
            if (equals <= 0) continue;
            var (key, value) = (part[..equals], part[(equals + 1)..]);
            if (key == "ts") timestamp = value;
            else if (key == "h1") signatures.Add(value);
        }
        if (timestamp is null || signatures.Count == 0 ||
            !long.TryParse(timestamp, NumberStyles.None, CultureInfo.InvariantCulture, out var seconds) ||
            seconds > DateTimeOffset.MaxValue.ToUnixTimeSeconds()) return false;
        var sent = DateTimeOffset.FromUnixTimeSeconds(seconds);
        if (now - sent > Tolerance || sent - now > Tolerance) return false;

        var signed = new byte[Encoding.UTF8.GetByteCount(timestamp) + 1 + body.Length];
        var length = Encoding.UTF8.GetBytes(timestamp, signed);
        signed[length] = (byte)':';
        body.CopyTo(signed, length + 1);
        var expected = HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), signed);
        var given = new byte[expected.Length];
        return signatures.Any(signature => signature.Length == expected.Length * 2 &&
            Convert.FromHexString(signature, given, out _, out _) == System.Buffers.OperationStatus.Done &&
            CryptographicOperations.FixedTimeEquals(given, expected));
    }

    /// <summary>The header Paddle would send for a body; for tests and local trials.</summary>
    public static string Sign(byte[] body, string secret, DateTimeOffset at)
    {
        var timestamp = at.ToUnixTimeSeconds().ToString(CultureInfo.InvariantCulture);
        var signed = Encoding.UTF8.GetBytes(timestamp + ":").Concat(body).ToArray();
        return $"ts={timestamp};h1={Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), signed))}";
    }
}

/// <summary>What a subscription notification tells us. Only subscription.* events change premium.</summary>
public sealed record SubscriptionEvent(string EventId, string EventType, DateTimeOffset OccurredAt, string SubscriptionId,
    string CustomerId, string Status, Guid? UserId, string? PriceId, DateTimeOffset? PeriodEndsAt, DateTimeOffset? CancelAt,
    DateTimeOffset? StartedAt = null, DateTimeOffset? EndedAt = null);

public static class PaddleEvents
{
    /// <summary>Reads a notification. Null for events other than subscriptions, and for anything malformed.</summary>
    public static SubscriptionEvent? Parse(byte[] body)
    {
        try
        {
            using var document = JsonDocument.Parse(body);
            var root = document.RootElement;
            var type = root.GetProperty("event_type").GetString() ?? "";
            if (!type.StartsWith("subscription.", StringComparison.Ordinal)) return null;
            var data = root.GetProperty("data");
            Guid? userId = data.TryGetProperty("custom_data", out var custom) && custom.ValueKind == JsonValueKind.Object &&
                custom.TryGetProperty("userId", out var user) && Guid.TryParse(user.GetString(), out var id) ? id : null;
            string? price = data.TryGetProperty("items", out var items) && items.ValueKind == JsonValueKind.Array && items.GetArrayLength() > 0 &&
                items[0].TryGetProperty("price", out var priceElement) && priceElement.TryGetProperty("id", out var priceId) ? priceId.GetString() : null;
            DateTimeOffset? periodEnds = data.TryGetProperty("current_billing_period", out var period) && period.ValueKind == JsonValueKind.Object
                ? Time(period, "ends_at") : null;
            DateTimeOffset? cancelAt = data.TryGetProperty("scheduled_change", out var change) && change.ValueKind == JsonValueKind.Object &&
                change.TryGetProperty("action", out var action) && action.GetString() == "cancel" ? Time(change, "effective_at") : null;
            return new SubscriptionEvent(
                root.GetProperty("event_id").GetString()!, type, root.GetProperty("occurred_at").GetDateTimeOffset(),
                data.GetProperty("id").GetString()!, data.GetProperty("customer_id").GetString()!, data.GetProperty("status").GetString()!,
                userId, price, periodEnds, cancelAt, Time(data, "started_at"),
                data.GetProperty("status").GetString() is "canceled" or "paused"
                    ? Time(data, "canceled_at") ?? Time(data, "paused_at") ?? root.GetProperty("occurred_at").GetDateTimeOffset() : null);
        }
        catch (Exception error) when (error is JsonException or KeyNotFoundException or InvalidOperationException or FormatException)
        {
            return null;
        }
    }

    private static DateTimeOffset? Time(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetDateTimeOffset() : null;
}
