using BelotRoom.Api.Rooms;
using Microsoft.AspNetCore.SignalR;

namespace BelotRoom.Api.Hubs;

public sealed class BelotHub : Hub
{
    private readonly RoomManager _rooms;

    public BelotHub(RoomManager rooms)
    {
        _rooms = rooms;
    }

    public async Task<RoomSnapshot> CreateRoom(string displayName)
    {
        RoomSnapshot snapshot;

        try
        {
            snapshot = _rooms.CreateRoom(
                Context.ConnectionId,
                displayName);
        }
        catch (ArgumentException ex)
        {
            throw new HubException(ex.Message);
        }
        catch (InvalidOperationException ex)
        {
            throw new HubException(ex.Message);
        }

        await Groups.AddToGroupAsync(
            Context.ConnectionId,
            snapshot.Code);

        await Clients.Group(snapshot.Code)
            .SendAsync("RoomUpdated", snapshot);

        return snapshot;
    }

    public async Task<RoomSnapshot> JoinRoom(
        string code,
        string displayName)
    {
        RoomSnapshot snapshot;

        try
        {
            snapshot = _rooms.JoinRoom(
                Context.ConnectionId,
                code,
                displayName);
        }
        catch (ArgumentException ex)
        {
            throw new HubException(ex.Message);
        }
        catch (InvalidOperationException ex)
        {
            throw new HubException(ex.Message);
        }

        await Groups.AddToGroupAsync(
            Context.ConnectionId,
            snapshot.Code);

        await Clients.Group(snapshot.Code)
            .SendAsync("RoomUpdated", snapshot);

        return snapshot;
    }

    public async Task LeaveRoom()
    {
        var result = _rooms.LeaveRoom(Context.ConnectionId);

        if (result is null)
        {
            return;
        }

        var (code, snapshot) = result.Value;

        await Groups.RemoveFromGroupAsync(
            Context.ConnectionId,
            code);

        if (snapshot is not null)
        {
            await Clients.Group(code)
                .SendAsync("RoomUpdated", snapshot);
        }
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        var result = _rooms.LeaveRoom(Context.ConnectionId);

        if (result is { } room && room.Snapshot is not null)
        {
            await Clients.Group(room.Code)
                .SendAsync("RoomUpdated", room.Snapshot);
        }

        await base.OnDisconnectedAsync(exception);
    }
}