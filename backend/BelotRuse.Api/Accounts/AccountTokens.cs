using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;

namespace BelotRuse.Api.Accounts;

/// <summary>Checks Supabase access tokens outside HTTP requests (the game hubs receive them as arguments).</summary>
public sealed class AccountTokens(AccountsOptions options, IConfigurationManager<OpenIdConnectConfiguration> keys)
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

/// <summary>Finds the photo to show on a signed-in player's seat.</summary>
public interface IPlayerPhotos
{
    /// <summary>The photo address for the token's player, or null for guests, players without a photo, or any failure.</summary>
    Task<string?> PhotoFor(string? accessToken);
}

/// <summary>Used when accounts are off: every player is a guest.</summary>
public sealed class NoPlayerPhotos : IPlayerPhotos
{
    public Task<string?> PhotoFor(string? accessToken) => Task.FromResult<string?>(null);
}

public sealed class AccountPlayerPhotos(AccountTokens tokens, IProfileStore store, ILogger<AccountPlayerPhotos> logger) : IPlayerPhotos
{
    public async Task<string?> PhotoFor(string? accessToken)
    {
        try
        {
            if (await tokens.UserId(accessToken) is not { } id) return null;
            return await store.PhotoVersion(id, CancellationToken.None) is { } version ? PhotoRules.Url(id, version) : null;
        }
        catch (Exception error)
        {
            // A photo is never worth breaking a game over.
            logger.LogWarning(error, "Could not look up a player's photo.");
            return null;
        }
    }
}
