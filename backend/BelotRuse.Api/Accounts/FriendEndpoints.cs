using System.Security.Claims;
using System.Text.Json;
using BelotRuse.Api.Social;
using Microsoft.AspNetCore.Http.HttpResults;

namespace BelotRuse.Api.Accounts;

/// <summary>Body of POST /api/friends: a friend code someone shared, or a suggested player you played with.</summary>
public sealed record FriendRequestBody(string? Code, Guid? UserId)
{
    /// <summary>The address of a player's page, when asked from there.</summary>
    public Guid? PlayerId { get; init; }
}

public sealed record FriendRequestView(string Result);

/// <summary>Signed-in only. Ids are handed out only to friends, people who asked you, and people you played with.</summary>
public static class FriendEndpoints
{
    public static void Map(RouteGroupBuilder api)
    {
        var friends = api.MapGroup("/friends").RequireAuthorization();
        friends.MapGet("", (ClaimsPrincipal user, IFriendStore store, BlockList blocks, IProfileStore profiles, CancellationToken cancel) =>
            List(user, store, cancel, blocks, profiles));
        friends.MapPost("", (FriendRequestBody body, ClaimsPrincipal user, IFriendStore store, SocialNotifier notifier, BlockList blocks, PlayerPages pages, CancellationToken cancel) =>
            Request(body, user, store, notifier, cancel, blocks, pages));
        friends.MapPost("/{friendId:guid}/accept", (Guid friendId, ClaimsPrincipal user, IFriendStore store, SocialNotifier notifier, CancellationToken cancel) =>
            Accept(friendId, user, store, notifier, cancel));
        friends.MapDelete("/{friendId:guid}", (Guid friendId, ClaimsPrincipal user, IFriendStore store, SocialNotifier notifier, CancellationToken cancel) =>
            Remove(friendId, user, store, notifier, cancel));
    }

    public static async Task<Results<Ok<FriendsData>, UnauthorizedHttpResult>> List(ClaimsPrincipal user, IFriendStore store, CancellationToken cancel,
        BlockList? blocks = null, IProfileStore? profiles = null)
    {
        if (AccountEndpoints.UserId(user) is not { } id) return TypedResults.Unauthorized();
        var data = await store.List(id, cancel);
        if (profiles is not null)
        {
            var pages = await profiles.PublicIds([.. data.Friends.Concat(data.Incoming).Concat(data.Outgoing).Concat(data.Suggestions).Select(person => person.Id)], cancel);
            IReadOnlyList<FriendPerson> WithPages(IReadOnlyList<FriendPerson> people) =>
                [.. people.Select(person => person with { PlayerId = pages.TryGetValue(person.Id, out var page) ? page : null })];
            data = new FriendsData(data.Code, WithPages(data.Friends), WithPages(data.Incoming), WithPages(data.Outgoing), WithPages(data.Suggestions));
        }
        if (blocks is null) return TypedResults.Ok(data);
        // Someone either of you blocked is never suggested.
        await blocks.Load(id, cancel);
        return TypedResults.Ok(data with { Suggestions = data.Suggestions.Where(person => !blocks.Apart(id, person.Id)).ToArray() });
    }

    public static async Task<Results<Ok<FriendRequestView>, BadRequest<string>, NotFound<FriendRequestView>, UnauthorizedHttpResult>> Request(
        FriendRequestBody body, ClaimsPrincipal user, IFriendStore store, SocialNotifier? notifier, CancellationToken cancel, BlockList? blocks = null,
        PlayerPages? pages = null)
    {
        if (AccountEndpoints.UserId(user) is not { } id) return TypedResults.Unauthorized();
        Guid? target;
        if (body.Code is not null)
        {
            if (FriendRules.Normalize(body.Code) is not { } code) return TypedResults.BadRequest("Invalid friend code.");
            target = await store.FindByCode(code, cancel);
        }
        else if (body.UserId is { } other)
        {
            // Only someone you sat at a table with can be added without their code.
            target = await store.PlayedTogether(id, other, cancel) ? other : null;
        }
        else if (body.PlayerId is { } page && pages is not null)
        {
            // The same rule from their page: someone you played with, or who has already asked you.
            target = await pages.Find(id, page, cancel) is { } found && await pages.Relation(id, found.UserId, cancel) is not "none" ? found.UserId : null;
        }
        else return TypedResults.BadRequest("Send a friend code.");

        if (target is not { } friend) return TypedResults.NotFound(View(FriendRequestResult.NotFound));
        // A block either way looks like an unknown code, so nobody learns they were blocked.
        if (blocks is not null)
        {
            await blocks.Load(id, cancel);
            if (blocks.Apart(id, friend)) return TypedResults.NotFound(View(FriendRequestResult.NotFound));
        }
        var result = await store.Request(id, friend, cancel);
        if (result is FriendRequestResult.Requested or FriendRequestResult.Accepted && notifier is not null)
            await notifier.FriendshipChanged(id, friend, cancel);
        return TypedResults.Ok(View(result));
    }

    public static async Task<Results<NoContent, NotFound, UnauthorizedHttpResult>> Accept(
        Guid friendId, ClaimsPrincipal user, IFriendStore store, SocialNotifier? notifier, CancellationToken cancel)
    {
        if (AccountEndpoints.UserId(user) is not { } id) return TypedResults.Unauthorized();
        if (!await store.Accept(id, friendId, cancel)) return TypedResults.NotFound();
        if (notifier is not null) await notifier.FriendshipChanged(id, friendId, cancel);
        return TypedResults.NoContent();
    }

    public static async Task<Results<NoContent, NotFound, UnauthorizedHttpResult>> Remove(
        Guid friendId, ClaimsPrincipal user, IFriendStore store, SocialNotifier? notifier, CancellationToken cancel)
    {
        if (AccountEndpoints.UserId(user) is not { } id) return TypedResults.Unauthorized();
        if (!await store.Remove(id, friendId, cancel)) return TypedResults.NotFound();
        if (notifier is not null) await notifier.FriendshipChanged(id, friendId, cancel);
        return TypedResults.NoContent();
    }

    private static FriendRequestView View(FriendRequestResult result) => new(JsonNamingPolicy.CamelCase.ConvertName(result.ToString()));
}
