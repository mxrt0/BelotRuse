using System.Security.Claims;
using BelotRuse.Api.Social;
using Microsoft.AspNetCore.Http.HttpResults;

namespace BelotRuse.Api.Accounts;

/// <summary>Signed-in only: the people you blocked, and blocking or unblocking someone by id.</summary>
public static class BlockEndpoints
{
    public static void Map(RouteGroupBuilder api)
    {
        var blocks = api.MapGroup("/blocks").RequireAuthorization();
        blocks.MapGet("", (ClaimsPrincipal user, BlockList list, CancellationToken cancel) => List(user, list, cancel));
        blocks.MapPost("/{userId:guid}", (Guid userId, ClaimsPrincipal user, BlockList list, IFriendStore friends, SocialNotifier notifier, CancellationToken cancel) =>
            Block(userId, user, list, friends, notifier, cancel));
        blocks.MapDelete("/{userId:guid}", (Guid userId, ClaimsPrincipal user, BlockList list, CancellationToken cancel) =>
            Unblock(userId, user, list, cancel));
    }

    public static async Task<Results<Ok<IReadOnlyList<FriendPerson>>, UnauthorizedHttpResult>> List(ClaimsPrincipal user, BlockList list, CancellationToken cancel) =>
        AccountEndpoints.UserId(user) is { } id ? TypedResults.Ok(await list.List(id, cancel)) : TypedResults.Unauthorized();

    public static async Task<Results<NoContent, NotFound, UnauthorizedHttpResult>> Block(
        Guid userId, ClaimsPrincipal user, BlockList list, IFriendStore friends, SocialNotifier? notifier, CancellationToken cancel)
    {
        if (AccountEndpoints.UserId(user) is not { } id) return TypedResults.Unauthorized();
        return await Apply(id, userId, list, friends, notifier, cancel) ? TypedResults.NoContent() : TypedResults.NotFound();
    }

    public static async Task<Results<NoContent, NotFound, UnauthorizedHttpResult>> Unblock(
        Guid userId, ClaimsPrincipal user, BlockList list, CancellationToken cancel)
    {
        if (AccountEndpoints.UserId(user) is not { } id) return TypedResults.Unauthorized();
        return await list.Unblock(id, userId, cancel) ? TypedResults.NoContent() : TypedResults.NotFound();
    }

    /// <summary>Blocks a player and ends any friendship or request between the two, telling both friend lists.</summary>
    public static async Task<bool> Apply(Guid userId, Guid other, BlockList list, IFriendStore? friends, SocialNotifier? notifier, CancellationToken cancel)
    {
        if (!await list.Block(userId, other, cancel)) return false;
        if (friends is not null && await friends.Remove(userId, other, cancel) && notifier is not null)
            await notifier.FriendshipChanged(userId, other, cancel);
        return true;
    }
}
