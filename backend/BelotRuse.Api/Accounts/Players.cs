using System.Security.Claims;
using System.Threading.RateLimiting;
using BelotRuse.Api.Cups;
using BelotRuse.Api.Rooms;

namespace BelotRuse.Api.Accounts;

/// <summary>A player's page address and who may open it (null: never chosen).</summary>
public sealed record ProfileAddress(Guid PublicId, string? Visibility)
{
    /// <summary>When the player last chose a new name; null when they never did.</summary>
    public DateTimeOffset? NameChangedAt { get; init; }
}

/// <summary>A profile found by its public address.</summary>
public sealed record FoundProfile(Guid UserId, string Name, string? Avatar, string? Color, long? PhotoVersion, string? Visibility);

/// <summary>A cup place on a player's page.</summary>
public sealed record PlayerCup(string CupId, string Game, int Place, DateTimeOffset StartsAt);

/// <summary>
/// What GET /api/players/{id} shows about someone: never their match history, friends, email, account id or when they
/// were last here. Achievements carry no dates for the same reason. Relation is "you", "friends", "requested",
/// "incoming", "canAdd" (you played together) or "none".
/// </summary>
public sealed record PlayerView(string Name, string? Avatar, string? Color, string? Photo, string Relation,
    MatchStats Belote, MatchStats Poker, MatchStats Santase, int? BeloteRating, int? SantaseRating,
    IReadOnlyList<string> Achievements, IReadOnlyList<PlayerCup> Cups);

/// <summary>Opens a player's page for another player. Hidden, blocked and unknown all look the same: null.</summary>
public sealed class PlayerPages(IProfileStore profiles, IFriendStore friends, BlockList blocks)
{
    public async Task<FoundProfile?> Find(Guid viewer, Guid publicId, CancellationToken cancellation)
    {
        if (await profiles.FindPublic(publicId, cancellation) is not { } found) return null;
        if (found.UserId == viewer) return found;
        await blocks.Load(viewer, cancellation);
        if (blocks.Apart(viewer, found.UserId)) return null;
        return found.Visibility switch
        {
            null or ProfileRules.Players => found,
            ProfileRules.Friends => await friends.AreFriends(viewer, found.UserId, cancellation) ? found : null,
            _ => null
        };
    }

    public async Task<string> Relation(Guid viewer, Guid other, CancellationToken cancellation) =>
        viewer == other ? "you" : await friends.Relation(viewer, other, cancellation) switch
        {
            FriendRelation.Friends => "friends",
            FriendRelation.Requested => "requested",
            FriendRelation.Incoming => "incoming",
            _ => await friends.PlayedTogether(viewer, other, cancellation) ? "canAdd" : "none"
        };
}

public static class PlayerEndpoints
{
    public const string Policy = "players";
    public const int PerMinute = 60;

    public static void AddPlayerPages(this IServiceCollection services)
    {
        services.AddSingleton<PlayerPages>();
        services.AddRateLimiter(options => options.AddPolicy(Policy, context => RateLimitPartition.GetFixedWindowLimiter(
            context.RequestServices.GetRequiredService<ClientAddress>().Of(context) ?? context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions { PermitLimit = PerMinute, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 })));
    }

    public static void Map(RouteGroupBuilder api) =>
        api.MapGet("/players/{publicId:guid}", async (Guid publicId, ClaimsPrincipal user, PlayerPages pages, IMatchStore matches,
                IAchievementStore achievements, ICupStore cups, CancellationToken cancel) =>
            AccountEndpoints.UserId(user) is not { } viewer ? Results.Unauthorized()
                : await View(viewer, publicId, pages, matches, achievements, cups, cancel) is { } view ? Results.Ok(view) : Results.NotFound())
            .RequireAuthorization().RequireRateLimiting(Policy);

    public static async Task<PlayerView?> View(Guid viewer, Guid publicId, PlayerPages pages, IMatchStore matches,
        IAchievementStore achievements, ICupStore cups, CancellationToken cancel)
    {
        if (await pages.Find(viewer, publicId, cancel) is not { } found) return null;
        var id = found.UserId;
        var stats = await matches.Stats(id, 0, cancel);
        return new PlayerView(found.Name, found.Avatar, found.Color, found.PhotoVersion is { } version ? PhotoRules.Url(id, version) : null,
            await pages.Relation(viewer, id, cancel), stats.Belote, stats.Poker, stats.Santase ?? new MatchStats(0, 0),
            stats.BeloteRating?.Rating, stats.SantaseRating?.Rating,
            [.. (await achievements.For(id, cancel)).Where(item => item.EarnedAt is not null).OrderByDescending(item => item.EarnedAt).Select(item => item.Id)],
            [.. (await cups.Awards(id, cancel)).Select(award => new PlayerCup(award.CupId, award.Game, award.Place, award.StartsAt))]);
    }
}
