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

    public static AccountsOptions From(IConfiguration configuration) => new()
    {
        SupabaseUrl = configuration["Supabase:Url"],
        PublishableKey = configuration["Supabase:PublishableKey"],
        ConnectionString = configuration.GetConnectionString("Accounts")
    };
}
