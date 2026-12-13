using BelotRuse.Api.Accounts;

namespace BelotRuse.Api.Monitoring;

public static class SecurityHeaders
{
    /// <summary>The page's Content-Security-Policy: our own origin, plus Supabase, Sentry and Umami only when they are configured.</summary>
    public static string ContentSecurityPolicy(string host, AccountsOptions accounts, MonitoringOptions monitoring)
    {
        var scripts = string.Concat(monitoring.ScriptOrigins.Select(origin => " " + origin));
        var connect = string.Concat((accounts.Enabled ? [accounts.Origin] : Array.Empty<string>())
            .Concat(monitoring.ConnectOrigins).Distinct().Select(origin => " " + origin));
        return $"default-src 'self'; script-src 'self'{scripts}; style-src 'self' 'unsafe-inline'; " +
            $"img-src 'self' data:; connect-src 'self' ws://{host} wss://{host}{connect}; " +
            "base-uri 'self'; object-src 'none'; frame-ancestors 'none'";
    }
}
