using Microsoft.AspNetCore.SignalR;
using Sentry.AspNetCore;

namespace BelotRuse.Api.Monitoring;

/// <summary>
/// Optional error reports (Sentry) and cookieless visit counts (Umami). Each is off unless its setting is present,
/// so CI, the smoke tests and local development run without them.
/// </summary>
public sealed class MonitoringOptions
{
    /// <summary>Sentry:Dsn. Server errors go here; the browser uses it too unless Sentry:BrowserDsn is set.</summary>
    public string? SentryDsn { get; init; }
    public string? BrowserSentryDsn { get; init; }
    /// <summary>Analytics:UmamiWebsiteId, from the Umami site's settings.</summary>
    public string? UmamiWebsiteId { get; init; }
    public string UmamiScriptUrl { get; init; } = "https://cloud.umami.is/script.js";

    public static MonitoringOptions From(IConfiguration configuration) => new()
    {
        SentryDsn = Value(configuration["Sentry:Dsn"]),
        BrowserSentryDsn = Value(configuration["Sentry:BrowserDsn"]),
        UmamiWebsiteId = Value(configuration["Analytics:UmamiWebsiteId"]),
        UmamiScriptUrl = Value(configuration["Analytics:UmamiScriptUrl"]) ?? "https://cloud.umami.is/script.js"
    };

    private static string? Value(string? setting) => string.IsNullOrWhiteSpace(setting) ? null : setting.Trim();

    public bool ServerErrors => Origin(SentryDsn) is not null;

    public void ConfigureSentry(SentryAspNetCoreOptions options, string environment)
    {
        options.Dsn = SentryDsn;
        // Player names, IP addresses and request bodies stay out of the reports.
        options.SendDefaultPii = false;
        options.MaxRequestBodySize = Sentry.Extensibility.RequestSize.None;
        options.TracesSampleRate = 0;
        options.Environment = environment;
        // A hub's way of telling a player no (a bad name, a full table). SignalR logs it as an error, but nothing broke.
        options.AddExceptionFilterForType<HubException>();
    }

    /// <summary>The DSN the browser reports to, or null when browser error reports are off.</summary>
    public string? BrowserDsn => Origin(BrowserSentryDsn ?? SentryDsn) is not null ? BrowserSentryDsn ?? SentryDsn : null;

    public bool Analytics => UmamiWebsiteId is not null && Origin(UmamiScriptUrl) is not null;

    /// <summary>Hosts the browser may load scripts from, beyond our own.</summary>
    public IEnumerable<string> ScriptOrigins => Analytics ? [Origin(UmamiScriptUrl)!] : [];

    /// <summary>Hosts the browser may send data to, beyond our own.</summary>
    public IEnumerable<string> ConnectOrigins
    {
        get
        {
            if (BrowserDsn is { } dsn) yield return Origin(dsn)!;
            if (!Analytics) yield break;
            yield return Origin(UmamiScriptUrl)!;
            // Umami Cloud's script sends events through its API gateway.
            if (Origin(UmamiScriptUrl) == "https://cloud.umami.is") yield return "https://api-gateway.umami.dev";
        }
    }

    /// <summary>"https://host" for an https address (a Sentry DSN carries its key before the host), else null.</summary>
    public static string? Origin(string? address) =>
        Uri.TryCreate(address, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps
            ? $"https://{uri.Authority[(uri.Authority.IndexOf('@') + 1)..]}" : null;
}
