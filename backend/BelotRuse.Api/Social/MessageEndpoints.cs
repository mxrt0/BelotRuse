using System.Security.Claims;
using BelotRuse.Api.Accounts;
using Microsoft.AspNetCore.Http.HttpResults;

namespace BelotRuse.Api.Social;

/// <summary>
/// Signed-in only. Reading friend messages; sending goes through SocialHub.SendMessage so the friend gets it live.
/// A conversation with someone who is no longer a friend (or blocked either way) is hidden and answers 404.
/// </summary>
public static class MessageEndpoints
{
    public static void Map(RouteGroupBuilder api)
    {
        var messages = api.MapGroup("/messages").RequireAuthorization();
        messages.MapGet("", (ClaimsPrincipal user, IMessageStore store, Messenger messenger, CancellationToken cancel) =>
            Conversations(user, store, messenger, cancel));
        messages.MapGet("/{friendId:guid}", (Guid friendId, long? before, ClaimsPrincipal user, IMessageStore store, Messenger messenger, CancellationToken cancel) =>
            Between(friendId, before, user, store, messenger, cancel));
        messages.MapPost("/{friendId:guid}/read", (Guid friendId, ClaimsPrincipal user, IMessageStore store, Messenger messenger, CancellationToken cancel) =>
            MarkRead(friendId, user, store, messenger, cancel));
    }

    public static async Task<Results<Ok<IReadOnlyList<Conversation>>, UnauthorizedHttpResult>> Conversations(
        ClaimsPrincipal user, IMessageStore store, Messenger messenger, CancellationToken cancel)
    {
        if (AccountEndpoints.UserId(user) is not { } id) return TypedResults.Unauthorized();
        List<Conversation> shown = [];
        foreach (var conversation in await store.Conversations(id, cancel))
            if (await messenger.CanTalk(id, conversation.FriendId, cancel)) shown.Add(conversation);
        return TypedResults.Ok<IReadOnlyList<Conversation>>(shown);
    }

    public static async Task<Results<Ok<IReadOnlyList<DirectMessage>>, NotFound, UnauthorizedHttpResult>> Between(
        Guid friendId, long? before, ClaimsPrincipal user, IMessageStore store, Messenger messenger, CancellationToken cancel)
    {
        if (AccountEndpoints.UserId(user) is not { } id) return TypedResults.Unauthorized();
        if (!await messenger.CanTalk(id, friendId, cancel)) return TypedResults.NotFound();
        return TypedResults.Ok(await store.Between(id, friendId, before, cancel));
    }

    public static async Task<Results<NoContent, NotFound, UnauthorizedHttpResult>> MarkRead(
        Guid friendId, ClaimsPrincipal user, IMessageStore store, Messenger messenger, CancellationToken cancel)
    {
        if (AccountEndpoints.UserId(user) is not { } id) return TypedResults.Unauthorized();
        if (!await messenger.CanTalk(id, friendId, cancel)) return TypedResults.NotFound();
        await store.MarkRead(id, friendId, cancel);
        return TypedResults.NoContent();
    }
}
