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

    public bool Enabled =>
        Uri.TryCreate(SupabaseUrl, UriKind.Absolute, out var url) && url.Scheme == Uri.UriSchemeHttps &&
        !string.IsNullOrWhiteSpace(PublishableKey) && !string.IsNullOrWhiteSpace(ConnectionString);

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

    public static AccountsOptions From(IConfiguration configuration) => new()
    {
        SupabaseUrl = configuration["Supabase:Url"],
        PublishableKey = configuration["Supabase:PublishableKey"],
        ConnectionString = configuration.GetConnectionString("Accounts") is { Length: > 0 } connection ? ToNpgsql(connection) : null
    };
}
