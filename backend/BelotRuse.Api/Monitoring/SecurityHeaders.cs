using BelotRuse.Api.Accounts;

namespace BelotRuse.Api.Monitoring;

public static class SecurityHeaders
{
    /// <summary>The page's Content-Security-Policy: our own origin, plus Supabase, Sentry, Umami and Paddle only when they are configured.</summary>
    public static string ContentSecurityPolicy(string host, AccountsOptions accounts, MonitoringOptions monitoring, Billing.BillingOptions? billing = null)
    {
        var scripts = string.Concat(monitoring.ScriptOrigins.Concat(billing?.ScriptOrigins ?? []).Select(origin => " " + origin));
        var connect = string.Concat((accounts.Supabase ? [accounts.Origin] : Array.Empty<string>())
            .Concat(monitoring.ConnectOrigins).Concat(billing?.ConnectOrigins ?? []).Distinct().Select(origin => " " + origin));
        // Paddle's checkout opens in a frame and styles its own overlay.
        var frames = billing?.FrameOrigins is { Count: > 0 } origins ? $"frame-src {string.Join(' ', origins)}; " : "";
        var paddleAssets = string.Concat((billing?.AssetOrigins ?? []).Select(origin => " " + origin));
        return $"default-src 'self'; script-src 'self'{scripts}; style-src 'self' 'unsafe-inline'{paddleAssets}; " +
            $"img-src 'self' data:{paddleAssets}; connect-src 'self' ws://{host} wss://{host}{connect}; {frames}" +
            "base-uri 'self'; object-src 'none'; frame-ancestors 'none'";
    }
}
