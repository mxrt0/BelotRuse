using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;

namespace BelotRuse.Api.Accounts;

/// <summary>Checks Supabase access tokens outside HTTP requests (the game hubs receive them as arguments).</summary>
public sealed class AccountTokens(AccountsOptions options, IConfigurationManager<OpenIdConnectConfiguration> keys) : IAccountTokens
{
    private readonly JsonWebTokenHandler _handler = new() { MapInboundClaims = false };

    public static TokenValidationParameters Parameters(AccountsOptions options) => new()
    {
        ValidIssuer = options.Issuer,
        ValidAudience = "authenticated",
        NameClaimType = "sub"
    };

    public async Task<Guid?> UserId(string? token)
    {
        if (string.IsNullOrWhiteSpace(token) || token.Length > 8192) return null;
        var configuration = await keys.GetConfigurationAsync(CancellationToken.None);
        var parameters = Parameters(options);
        parameters.IssuerSigningKeys = configuration.SigningKeys;
        var result = await _handler.ValidateTokenAsync(token, parameters);
        return result.IsValid && Guid.TryParse(result.ClaimsIdentity.FindFirst("sub")?.Value, out var id) ? id : null;
    }
}

/// <summary>A signed-in player as the rooms see them. BeloteRating is public (it's on the leaderboard); UserId never leaves the server.</summary>
public sealed record PlayerAccount(Guid UserId, string? Photo, int? BeloteRating = null, int? SantaseRating = null)
{
    /// <summary>Premium (paid or a cup prize) runs until then; the seat shows it and unlocks premium reactions.</summary>
    public DateTimeOffset? PremiumUntil { get; init; }
    /// <summary>The address of the player's page, which others at the table may open.</summary>
    public Guid? PublicId { get; init; }
    /// <summary>The account's name, which the seat takes whatever name the browser sent; null when it could not be read.</summary>
    public string? Name { get; init; }
}

/// <summary>Identifies the player behind an access token that a game hub receives.</summary>
public interface IPlayerAccounts
{
    /// <summary>The token's account, or null for guests and on any failure.</summary>
    Task<PlayerAccount?> Identify(string? accessToken);
}

/// <summary>Used when accounts are off: every player is a guest.</summary>
public sealed class NoPlayerAccounts : IPlayerAccounts
{
    public Task<PlayerAccount?> Identify(string? accessToken) => Task.FromResult<PlayerAccount?>(null);
}

/// <summary>Turns a checked token into the seat's account: photo, ratings and premium. Supabase or test tokens.</summary>
public sealed class SupabasePlayerAccounts(IAccountTokens tokens, IProfileStore store, IMatchStore matches, ILogger<SupabasePlayerAccounts> logger,
    Billing.IPremiumStore? premium = null) : IPlayerAccounts
{
    public async Task<PlayerAccount?> Identify(string? accessToken)
    {
        try
        {
            if (await tokens.UserId(accessToken) is not { } id) return null;
            var name = (await store.GetOrCreate(id, CancellationToken.None)).DisplayName;
            if (name.Length == 0)
            {
                // Every account has a name; one that never got it gets it here, so a table can't be joined under any other.
                await store.Save(id, await store.GetOrCreate(id, CancellationToken.None), CancellationToken.None);
                name = (await store.GetOrCreate(id, CancellationToken.None)).DisplayName;
            }
            var version = await store.PhotoVersion(id, CancellationToken.None);
            var belote = await matches.Rating(id, MatchRecord.Belote, CancellationToken.None);
            var santase = await matches.Rating(id, MatchRecord.Santase, CancellationToken.None);
            var status = premium is null ? null : await premium.Status(id, CancellationToken.None);
            return new PlayerAccount(id, version is { } v ? PhotoRules.Url(id, v) : null, belote?.Rating, santase?.Rating)
                { Name = name, PremiumUntil = status?.Until, PublicId = (await store.Address(id, CancellationToken.None)).PublicId };
        }
        catch (Exception error)
        {
            // An account lookup is never worth breaking a game over.
            logger.LogWarning(error, "Could not identify a signed-in player.");
            return null;
        }
    }
}
