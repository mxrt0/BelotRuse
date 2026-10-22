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
        else
        {
            await Clients.Group(code)
                .SendAsync("RoomClosed");
        }
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        var result = _rooms.LeaveRoom(Context.ConnectionId);

        if (result is { } room)
        {
            if (room.Snapshot is not null)
            {
                await Clients.Group(room.Code)
                    .SendAsync("RoomUpdated", room.Snapshot);
            }
            else
            {
                await Clients.Group(room.Code)
                    .SendAsync("RoomClosed");
            }
        }

        await base.OnDisconnectedAsync(exception);
    }

    public async Task<GameSnapshot> StartGame()
    {
        IReadOnlyDictionary<string, GameSnapshot> snapshots;

        try
        {
            snapshots = _rooms.StartGame(Context.ConnectionId);
        }
        catch (InvalidOperationException ex)
        {
            throw new HubException(ex.Message);
        }

        foreach (var (connectionId, snapshot) in snapshots)
        {
            if (connectionId == Context.ConnectionId)
            {
                continue;
            }

            await Clients.Client(connectionId)
                .SendAsync("GameStarted", snapshot);
        }

        return snapshots[Context.ConnectionId];
    }
    public async Task<BiddingSnapshot> SubmitBid(BidRequest request)
    {
        BidSubmissionResult result;

        try
        {
            result = _rooms.SubmitBid(
                Context.ConnectionId,
                request);
        }
        catch (Exception ex) when (
            ex is ArgumentException or InvalidOperationException)
        {
            throw new HubException(ex.Message);
        }

        if (result.PrivateSnapshots is not null)
        {
            foreach (var (connectionId, snapshot)
                     in result.PrivateSnapshots)
            {
                await Clients.Client(connectionId)
                    .SendAsync("GameStateUpdated", snapshot);
            }
        }

        await Clients.Group(result.PublicState.RoomCode)
            .SendAsync("BiddingUpdated", result.PublicState);

        return result.PublicState;
    }

    public async Task<TrickUpdate> PlayCard(CardPlayRequest request)
    {
        CardPlaySubmissionResult result;

        try
        {
            result = _rooms.SubmitCard(
                Context.ConnectionId,
                request);
        }
        catch (Exception ex) when (
            ex is ArgumentException or InvalidOperationException)
        {
            throw new HubException(ex.Message);
        }

        await Clients.Caller.SendAsync(
            "GameStateUpdated",
            result.PrivateSnapshot);

        await Clients.Group(result.PublicState.RoomCode)
            .SendAsync("TrickUpdated", result.PublicState);

        return result.PublicState;
    }

    public async Task<BiddingSnapshot> NextDeal()
    {
        NextDealResult result;

        try
        {
            result = _rooms.StartNextDeal(
                Context.ConnectionId);
        }
        catch (InvalidOperationException ex)
        {
            throw new HubException(ex.Message);
        }

        foreach (var (connectionId, snapshot)
                 in result.PrivateSnapshots)
        {
            await Clients.Client(connectionId)
                .SendAsync("GameStateUpdated", snapshot);
        }

        await Clients.Group(result.PublicState.RoomCode)
            .SendAsync("BiddingUpdated", result.PublicState);

        return result.PublicState;
    }

    public async Task<AnnouncementUpdate> DeclareAnnouncement(
    AnnouncementRequest request)
    {
        AnnouncementUpdate update;

        try
        {
            update = _rooms.SubmitAnnouncement(
                Context.ConnectionId,
                request);
        }
        catch (Exception ex) when (
            ex is ArgumentException or InvalidOperationException)
        {
            throw new HubException(ex.Message);
        }

        await Clients.Group(update.RoomCode)
            .SendAsync("AnnouncementDeclared", update);

        return update;
    }

    public GameSnapshot GetMyGame()
    {
        try
        {
            return _rooms.GetMyGame(Context.ConnectionId);
        }
        catch (InvalidOperationException ex)
        {
            throw new HubException(ex.Message);
        }
    }
}