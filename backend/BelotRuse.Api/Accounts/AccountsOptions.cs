using Npgsql;

namespace BelotRuse.Api.Accounts;

/// <summary>
/// Supabase settings. Accounts are on only when all three values are set; otherwise the site runs
/// guest-only, which is how CI, the Docker smoke tests and local development without a project work.
/// </summary>
public sealed class AccountsOptions
{
    public string? SupabaseUrl { get; init; }
    public string? PublishableKey { get; init; }
    public string? ConnectionString { get; init; }

    /// <summary>Test accounts asked for (<c>DevAccounts:Enabled</c>); see <see cref="Dev"/>.</summary>
    public bool DevAccounts { get; init; }

    /// <summary>Real accounts: Supabase signs players in and Postgres keeps the data.</summary>
    public bool Supabase =>
        Uri.TryCreate(SupabaseUrl, UriKind.Absolute, out var url) && url.Scheme == Uri.UriSchemeHttps &&
        !string.IsNullOrWhiteSpace(PublishableKey) && !string.IsNullOrWhiteSpace(ConnectionString);

    /// <summary>In-memory test accounts, for development and CI. Never alongside Supabase.</summary>
    public bool Dev => DevAccounts && !Supabase;

    /// <summary>Test accounts let anyone sign in as anyone, so a Production server refuses to start with them.</summary>
    public void CheckEnvironment(bool production)
    {
        if (DevAccounts && production)
            throw new InvalidOperationException("DevAccounts:Enabled is for development and CI only; it is refused in Production.");
    }

    /// <summary>Accounts of either kind: profiles, friends, cups, premium and leagues are on.</summary>
    public bool Enabled => Supabase || Dev;

    public string Origin => new Uri(SupabaseUrl!).GetLeftPart(UriPartial.Authority);

    /// <summary>Supabase Auth signs its access tokens with this issuer.</summary>
    public string Issuer => $"{Origin}/auth/v1";

    /// <summary>Public keys that verify Supabase access tokens.</summary>
    public string JwksUrl => $"{Issuer}/.well-known/jwks.json";

    /// <summary>
    /// The connection string in Npgsql's key=value form. Supabase's dashboard shows a postgresql:// URI
    /// by default, so that form is converted; the ".NET" form passes through unchanged.
    /// </summary>
    public static string ToNpgsql(string connectionString)
    {
        var value = connectionString.Trim();
        if (!value.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
            !value.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
            return value;

        var uri = new Uri(value);
        var credentials = uri.UserInfo.Split(':', 2);
        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.IsDefaultPort || uri.Port < 0 ? 5432 : uri.Port,
            Database = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/')) is { Length: > 0 } database ? database : "postgres",
            Username = Uri.UnescapeDataString(credentials[0]),
            Password = credentials.Length > 1 ? Uri.UnescapeDataString(credentials[1]) : null,
            SslMode = SslMode.Require
        };
        return builder.ConnectionString;
    }

    /// <summary>Supabase's free pooler takes 15 connections in all, and a deploy briefly runs two servers. Npgsql's default is 100.</summary>
    public const int MaxPoolSize = 7;

    /// <summary>Limits the pool unless the connection string sets its own size.</summary>
    public static string WithPoolLimit(string connectionString)
    {
        var builder = new NpgsqlConnectionStringBuilder(connectionString);
        if (builder.MaxPoolSize == new NpgsqlConnectionStringBuilder().MaxPoolSize) builder.MaxPoolSize = MaxPoolSize;
        return builder.ConnectionString;
    }

    public static AccountsOptions From(IConfiguration configuration) => new()
    {
        SupabaseUrl = configuration["Supabase:Url"],
        PublishableKey = configuration["Supabase:PublishableKey"],
        ConnectionString = configuration.GetConnectionString("Accounts") is { Length: > 0 } connection ? WithPoolLimit(ToNpgsql(connection)) : null,
        DevAccounts = configuration.GetValue("DevAccounts:Enabled", false)
    };
}
