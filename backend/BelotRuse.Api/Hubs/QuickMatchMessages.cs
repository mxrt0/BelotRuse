using BelotRuse.Api.Rooms;
using Microsoft.AspNetCore.SignalR;

namespace BelotRuse.Api.Hubs;

/// <summary>Messages for players waiting for a quick match. They go only to the people in the queue.</summary>
public static class QuickMatchMessages
{
    public static async Task SendQueue(IHubClients<IClientProxy> clients, RoomManager rooms, CancellationToken cancel = default)
    {
        var waiting = rooms.QueuedConnections();
        if (waiting.Count > 0)
            await clients.Clients(waiting).SendAsync("QueueChanged", rooms.QueueStatus(), cancel);
    }

    /// <summary>Puts each seated player in the room's group and hands them their own seat credentials.</summary>
    public static async Task SendFound(IHubClients<IClientProxy> clients, IGroupManager groups, QuickMatchFound match, CancellationToken cancel = default)
    {
        foreach (var (connectionId, session) in match.Sessions)
        {
            await groups.AddToGroupAsync(connectionId, match.RoomCode, cancel);
            await clients.Client(connectionId).SendAsync("MatchFound", session, cancel);
        }
    }
}
