using System.Buffers.Text;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using BelotRuse.Api.Billing;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace BelotRuse.Api.Accounts;

/// <summary>Checks an access token and returns the account it belongs to.</summary>
public interface IAccountTokens
{
    Task<Guid?> UserId(string? token);
}

/// <summary>
/// Test accounts for local development and CI (<c>DevAccounts:Enabled</c>, ignored whenever Supabase is configured).
/// Anyone signs in with just a name: the token is "dev." plus the name in base64url, and the id is a hash of the name,
/// so the same name is the same account until the server restarts. Everything lives in memory.
/// </summary>
public static class DevAccountRules
{
    public const string Prefix = "dev.";
    public const int MaxName = 24;

    public static string Token(string name) => Prefix + Base64Url.EncodeToString(Encoding.UTF8.GetBytes(name.Trim()));

    public static Guid IdFor(string name) =>
        new(SHA256.HashData(Encoding.UTF8.GetBytes("belotruse-dev:" + name.Trim().ToLowerInvariant())).AsSpan(0, 16));

    /// <summary>The test account a token names, or null for anything else (a real token, garbage, an empty or long name).</summary>
    public static (Guid Id, string Name)? Read(string? token)
    {
        if (token is null || !token.StartsWith(Prefix, StringComparison.Ordinal) || token.Length > 200) return null;
        try
        {
            var name = Encoding.UTF8.GetString(Base64Url.DecodeFromChars(token.AsSpan(Prefix.Length))).Trim();
            return name.Length is > 0 and <= MaxName && !name.Any(char.IsControl) ? (IdFor(name), name) : null;
        }
        catch (FormatException)
        {
            return null;
        }
    }
}

public sealed class DevTokens : IAccountTokens
{
    public Task<Guid?> UserId(string? token) => Task.FromResult(DevAccountRules.Read(token)?.Id);
}

/// <summary>Signs HTTP requests in with a test token, the way JwtBearer does with a Supabase one.</summary>
public sealed class DevAuthenticationHandler(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "DevAccounts";

    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var header = Request.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer ", StringComparison.Ordinal)) return Task.FromResult(AuthenticateResult.NoResult());
        if (DevAccountRules.Read(header["Bearer ".Length..]) is not { } account)
            return Task.FromResult(AuthenticateResult.Fail("Not a test token."));
        var identity = new ClaimsIdentity([new Claim("sub", account.Id.ToString()), new Claim("name", account.Name)], SchemeName, "sub", null);
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), SchemeName)));
    }
}

public sealed record DevPremiumBody(int Days);

public static class DevAccountEndpoints
{
    /// <summary>Test-only helpers. Mapped only with test accounts on.</summary>
    public static void MapDevAccounts(this WebApplication app)
    {
        var dev = app.MapGroup("/api/dev").RequireAuthorization();
        // Gives the caller premium for some days (as a prize would), or takes it away with 0.
        dev.MapPost("/premium", (DevPremiumBody body, ClaimsPrincipal user, IPremiumStore store, TimeProvider time) =>
        {
            if (AccountEndpoints.UserId(user) is not { } id || store is not InMemoryPremiumStore memory) return Results.NotFound();
            memory.Clear(id);
            if (body.Days > 0) memory.AddPrize(id, new PrizeGrant(time.GetUtcNow(), Math.Min(body.Days, 366)));
            return Results.NoContent();
        });
    }
}
