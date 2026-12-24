using BelotRuse.Api.Accounts;
using Microsoft.AspNetCore.SignalR;

namespace BelotRuse.Api.Social;

/// <summary>
/// Friends' online status and table invites. A signed-in browser connects on any page and calls Hello with its
/// Supabase token; guests and a server without accounts get false and nothing else. No game state goes through here.
/// </summary>
public sealed class SocialHub(Presence presence, IPlayerAccounts accounts, IServiceProvider services) : Hub
{
    public const string Path = "/hubs/social";

    public async Task<bool> Hello(string? accessToken)
    {
        if (services.GetService<IFriendStore>() is not { } friends) return false;
        if (await accounts.Identify(accessToken) is not { } account) return false;
        var ids = await friends.FriendIds(account.UserId, Context.ConnectionAborted);
        if (presence.Join(Context.ConnectionId, account.UserId, ids))
            await SocialNotifier.TellFriends(Clients, presence, account.UserId);
        return true;
    }

    public IReadOnlyList<FriendPresence> Statuses() =>
        presence.UserOf(Context.ConnectionId) is { } id ? presence.FriendStatuses(id) : [];

    public async Task<string> Invite(Guid friendId)
    {
        if (presence.UserOf(Context.ConnectionId) is not { } id) return Name(InviteResult.NotSignedIn);
        var push = services.GetService<PushNotifications>();
        var friends = presence.Friends(id) ?? [];
        var notifiable = push is not null && friends.Contains(friendId) && (await push.Reachable([friendId], Context.ConnectionAborted)).Count > 0;
        var (result, invite) = presence.Invite(id, friendId, notifiable);
        if (invite is null) return Name(result);
        if (presence.Connections(friendId) is { Count: > 0 } connections) await Clients.Clients(connections).SendAsync("Invited", invite);
        else if (notifiable) await push!.Invite(invite, friendId, Context.ConnectionAborted);
        return Name(result);
    }

    /// <summary>Friends who are away but get invites as a notification, so the invite list can offer them.</summary>
    public async Task<IReadOnlyList<Guid>> Notifiable() =>
        presence.UserOf(Context.ConnectionId) is { } id && services.GetService<PushNotifications>() is { } push
            ? await push.Reachable(presence.Friends(id) ?? [], Context.ConnectionAborted) : [];

    /// <summary>
    /// Sends a message to a friend: stored for 30 days, pushed to the friend's open tabs and to the sender's other tabs.
    /// </summary>
    public async Task<DirectMessage> SendMessage(Guid friendId, string text)
    {
        if (presence.UserOf(Context.ConnectionId) is not { } id || services.GetService<Messenger>() is not { } messenger)
            throw new HubException(MessageRules.NotFriends);
        DirectMessage message;
        try { message = await messenger.Send(id, friendId, text, Context.ConnectionAborted); }
        catch (InvalidOperationException error) { throw new HubException(error.Message); }
        var others = presence.Connections(friendId).Concat(presence.Connections(id).Where(connection => connection != Context.ConnectionId)).ToArray();
        if (others.Length > 0) await Clients.Clients(others).SendAsync("DirectMessage", message);
        // In the background: the sender doesn't wait for it.
        if (services.GetService<PushNotifications>() is { } push) _ = push.Message(id, friendId, CancellationToken.None);
        return message;
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        if (presence.Leave(Context.ConnectionId) is { } gone)
            await SocialNotifier.TellFriends(Clients, presence, gone);
        await base.OnDisconnectedAsync(exception);
    }

    private static string Name(InviteResult result) => System.Text.Json.JsonNamingPolicy.CamelCase.ConvertName(result.ToString());
}

/// <summary>Pushes presence and friend-list changes to the friends who are online.</summary>
public sealed class SocialNotifier(IHubContext<SocialHub> hub, Presence presence, IFriendStore friends)
{
    /// <summary>Sends a player's current status to each of their online friends.</summary>
    public static async Task TellFriends(IHubClients<IClientProxy> clients, Presence presence, Guid userId, IEnumerable<Guid>? friendIds = null)
    {
        var status = presence.Status(userId);
        foreach (var friend in friendIds ?? presence.Friends(userId) ?? [])
            if (presence.Connections(friend) is { Count: > 0 } connections)
                await clients.Clients(connections).SendAsync("PresenceChanged", status);
    }

    /// <summary>After a request, accept or removal: reloads both players' friend lists and tells their open tabs.</summary>
    public async Task FriendshipChanged(Guid a, Guid b, CancellationToken cancellation)
    {
        foreach (var user in new[] { a, b })
        {
            if (presence.Connections(user) is not { Count: > 0 } connections) continue;
            presence.SetFriends(user, await friends.FriendIds(user, cancellation));
            await hub.Clients.Clients(connections).SendAsync("FriendsChanged", cancellation);
        }
    }
}
