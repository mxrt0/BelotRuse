using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Http.HttpResults;

namespace BelotRuse.Api.Accounts;

public sealed record ClientConfig(bool Accounts, string? SupabaseUrl, string? PublishableKey);

public static class AccountEndpoints
{
    public static void MapAccounts(this WebApplication app, AccountsOptions options)
    {
        var api = app.MapGroup("/api");
        api.MapGet("/config", () => Config(options));
        if (options.Enabled)
        {
            var profile = api.MapGroup("/profile").RequireAuthorization();
            profile.MapGet("", (ClaimsPrincipal user, IProfileStore store, CancellationToken cancel) => Get(user, store, cancel));
            profile.MapPut("", async (HttpRequest request, ClaimsPrincipal user, IProfileStore store, CancellationToken cancel) =>
            {
                var body = await ReadLimited(request, cancel);
                return body is null
                    ? (IResult)TypedResults.StatusCode(StatusCodes.Status413PayloadTooLarge)
                    : await Put(user, store, body, cancel);
            });
        }
        // Unknown API paths must not fall through to index.html.
        api.MapFallback(() => TypedResults.NotFound());
    }

    public static Ok<ClientConfig> Config(AccountsOptions options) => TypedResults.Ok(options.Enabled
        ? new ClientConfig(true, options.Origin, options.PublishableKey)
        : new ClientConfig(false, null, null));

    public static async Task<Results<Ok<Profile>, UnauthorizedHttpResult>> Get(ClaimsPrincipal user, IProfileStore store, CancellationToken cancel) =>
        UserId(user) is { } id ? TypedResults.Ok(await store.GetOrCreate(id, cancel)) : TypedResults.Unauthorized();

    public static async Task<Results<Ok<Profile>, BadRequest<string>, UnauthorizedHttpResult>> Put(
        ClaimsPrincipal user, IProfileStore store, string body, CancellationToken cancel)
    {
        if (UserId(user) is not { } id) return TypedResults.Unauthorized();
        var (profile, error) = ProfileRules.Parse(body);
        if (profile is null) return TypedResults.BadRequest(error!);
        await store.Save(id, profile, cancel);
        return TypedResults.Ok(profile);
    }

    /// <summary>Supabase puts the user's id in the token's "sub" claim.</summary>
    public static Guid? UserId(ClaimsPrincipal user) =>
        Guid.TryParse(user.FindFirstValue("sub"), out var id) ? id : null;

    private static async Task<string?> ReadLimited(HttpRequest request, CancellationToken cancel)
    {
        if (request.ContentLength > ProfileRules.MaxRequestBytes) return null;
        var buffer = new byte[ProfileRules.MaxRequestBytes + 1];
        var length = 0;
        int read;
        while (length < buffer.Length && (read = await request.Body.ReadAsync(buffer.AsMemory(length), cancel)) > 0) length += read;
        return length > ProfileRules.MaxRequestBytes ? null : Encoding.UTF8.GetString(buffer, 0, length);
    }
}
