using BelotRuse.Api.Accounts;
using BelotRuse.Api.Rooms;
using BelotRuse.Api.Social;
using Microsoft.AspNetCore.SignalR;

namespace BelotRuse.Api.Hubs;

public sealed class BelotHub : Hub
{
    private readonly RoomManager _rooms;
    private readonly IPlayerAccounts _accounts;
    private readonly BlockList _blocks;
    private readonly IServiceProvider _services;

    public BelotHub(RoomManager rooms, IPlayerAccounts accounts, BlockList blocks, IServiceProvider services)
    {
        _rooms = rooms;
        _accounts = accounts;
        _blocks = blocks;
        _services = services;
    }

    public async Task<RoomSession> CreateRoom(string displayName)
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

        await PublishRoomChanged(snapshot.Code);

        return new RoomSession(
             snapshot,
             _rooms.GetReconnectToken(Context.ConnectionId));
    }

    public async Task<RoomSession> JoinRoom(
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

        await PublishRoomChanged(snapshot.Code);

        return new RoomSession(
            snapshot,
            _rooms.GetReconnectToken(Context.ConnectionId));
    }

    /// <summary>Sends a line of table chat. Only seated players write; everyone at the table and every spectator reads it.</summary>
    public async Task SendChat(string text)
    {
        ChatMessage message;
        string code;
        try
        {
            var sender = _rooms.ChatSender(Context.ConnectionId);
            code = sender.Code;
            message = _services.GetRequiredService<TableChat>().Post("belote", sender.Code, sender.Seat, sender.Name, text);
        }
        catch (InvalidOperationException error) { throw new HubException(error.Message); }
        await Clients.Group(code).SendAsync("ChatMessage", message);
    }

    /// <summary>The table's recent chat, for a player or spectator who just arrived or reconnected.</summary>
    public IReadOnlyList<ChatMessage> GetChat()
    {
        try { return _services.GetRequiredService<TableChat>().Log("belote", _rooms.ChatRoom(Context.ConnectionId)); }
        catch (InvalidOperationException error) { throw new HubException(error.Message); }
    }

    public async Task SendReaction(string reaction)
    {
        PlayerCallout callout;
        try
        {
            callout = _rooms.SendReaction(Context.ConnectionId, reaction);
        }
        catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
        {
            throw new HubException(ex.Message);
        }

        await Clients.Group(callout.RoomCode).SendAsync("PlayerCalled", callout);
    }

    public async Task SetBot(string seat, bool enabled)
    {
        RoomSnapshot room;
        try { room = _rooms.SetBot(Context.ConnectionId, seat, enabled); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException)
        { throw new HubException(error.Message); }
        await PublishRoomChanged(room.Code);
    }

    public async Task SetTurnTimer(int seconds)
    {
        RoomSnapshot room;
        try { room = _rooms.SetTurnTimer(Context.ConnectionId, seconds); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException)
        { throw new HubException(error.Message); }
        await PublishRoomChanged(room.Code);
    }

    public async Task SetRuleSet(string ruleSet)
    {
        RoomSnapshot room;
        try { room = _rooms.SetRuleSet(Context.ConnectionId, ruleSet); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException)
        { throw new HubException(error.Message); }
        await PublishRoomChanged(room.Code);
    }

    public async Task SetHouseRule(string rule, int value)
    {
        RoomSnapshot room;
        try { room = _rooms.SetHouseRule(Context.ConnectionId, rule, value); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException)
        { throw new HubException(error.Message); }
        await PublishRoomChanged(room.Code);
    }

    public async Task SetListing(bool isPublic, string? name)
    {
        RoomSnapshot room;
        try { room = _rooms.SetListing(Context.ConnectionId, isPublic, name); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException)
        { throw new HubException(error.Message); }
        await PublishRoomChanged(room.Code);
    }

    // Callable before joining a room; the entry screen polls it.
    public IReadOnlyList<PublicRoomView> ListPublicRooms() => _rooms.ListPublicRooms();

    /// <summary>Joins quick match. A signed-in player sends their token so nobody they blocked, or who blocked them, sits with them.</summary>
    public async Task<QuickQueueStatus> FindMatch(string displayName, string? accessToken)
    {
        var account = await _accounts.Identify(accessToken);
        if (account is not null) await _blocks.Load(account.UserId, Context.ConnectionAborted);
        QuickQueueStatus status;
        try { status = _rooms.FindMatch(Context.ConnectionId, displayName, account?.UserId); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException)
        { throw new HubException(error.Message); }
        await QuickMatchMessages.SendQueue(Clients, _rooms);
        return status;
    }

    /// <summary>Joins the open Belote cup: signed-in players only, seated with other cup players (bots fill in).</summary>
    public async Task<QuickQueueStatus> FindCupMatch(string displayName, string? accessToken)
    {
        var account = await _accounts.Identify(accessToken)
            ?? throw new HubException("Влез в профила си, за да играеш в купата.");
        var cup = _services.GetRequiredService<Cups.CupSchedule>().Open("belote", _services.GetRequiredService<TimeProvider>().GetUtcNow())
            ?? throw new HubException("Купата не е отворена в момента.");
        await _blocks.Load(account.UserId, Context.ConnectionAborted);
        QuickQueueStatus status;
        try { status = _rooms.FindCupMatch(Context.ConnectionId, displayName, account.UserId, cup); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException)
        { throw new HubException(error.Message); }
        await QuickMatchMessages.SendQueue(Clients, _rooms);
        return status;
    }

    /// <summary>Joins a private league's queue: seated only with other members, at least two of them per table.</summary>
    public async Task<QuickQueueStatus> FindLeagueMatch(string code, string displayName, string? accessToken)
    {
        var account = await _accounts.Identify(accessToken)
            ?? throw new HubException("Влез в профила си, за да играеш в лигата.");
        var (season, error) = await Leagues.LeaguePlay.Season(_services, code, "belote", account.UserId, Context.ConnectionAborted);
        if (season is null) throw new HubException(error);
        await _blocks.Load(account.UserId, Context.ConnectionAborted);
        QuickQueueStatus status;
        try { status = _rooms.FindCupMatch(Context.ConnectionId, displayName, account.UserId, season); }
        catch (Exception failure) when (failure is ArgumentException or InvalidOperationException)
        { throw new HubException(failure.Message); }
        await QuickMatchMessages.SendQueue(Clients, _rooms);
        return status;
    }

    public async Task CancelMatch()
    {
        if (_rooms.CancelMatch(Context.ConnectionId)) await QuickMatchMessages.SendQueue(Clients, _rooms);
    }

    public async Task ShowPhoto(string? accessToken)
    {
        var account = await _accounts.Identify(accessToken);
        // Loaded first, so the snapshot this change triggers already mutes anyone this player blocked.
        if (account is not null) await _blocks.Load(account.UserId, Context.ConnectionAborted);
        RoomSnapshot room;
        try { room = _rooms.SetAccount(Context.ConnectionId, account); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException)
        { throw new HubException(error.Message); }
        await PublishRoomChanged(room.Code);
    }

    /// <summary>Blocks the signed-in player at a seat. The game goes on; their reactions are hidden from you from now on.</summary>
    public async Task Block(string seat)
    {
        (Guid Me, Guid Other) target;
        try { target = _rooms.AccountTarget(Context.ConnectionId, seat); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException)
        { throw new HubException(error.Message); }
        await BlockEndpoints.Apply(target.Me, target.Other, _blocks, _services.GetService<IFriendStore>(),
            _services.GetService<SocialNotifier>(), Context.ConnectionAborted);
    }

    public async Task Report(string seat, string reason)
    {
        (Guid Me, Guid Other) target;
        try { ReportRules.Validate(reason); target = _rooms.AccountTarget(Context.ConnectionId, seat); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException)
        { throw new HubException(error.Message); }
        if (await _services.GetRequiredService<IReportStore>().Add(target.Me, target.Other, "belote", reason, Context.ConnectionAborted)
            == ReportResult.LimitReached)
            throw new HubException(ReportRules.LimitReached);
    }

    public async Task SetAppearance(string avatar, string color)
    {
        RoomSnapshot room;
        try { room = _rooms.SetAppearance(Context.ConnectionId, avatar, color); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException)
        { throw new HubException(error.Message); }
        await PublishRoomChanged(room.Code);
    }

    public async Task SetBotLevel(string seat, string level)
    {
        RoomSnapshot room;
        try { room = _rooms.SetBotLevel(Context.ConnectionId, seat, level); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException)
        { throw new HubException(error.Message); }
        await PublishRoomChanged(room.Code);
    }

    public async Task FillWithBots()
    {
        RoomSnapshot room;
        try { room = _rooms.FillWithBots(Context.ConnectionId); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException)
        { throw new HubException(error.Message); }
        await PublishRoomChanged(room.Code);
    }

    public async Task ChooseSeat(string seat)
    {
        RoomSnapshot room;
        try
        {
            room = _rooms.ChooseSeat(Context.ConnectionId, seat);
        }
        catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
        {
            throw new HubException(ex.Message);
        }

        await PublishRoomChanged(room.Code);
    }

    public RoomSyncSnapshot SyncRoom()
    {
        try
        {
            return _rooms.SyncRoom(Context.ConnectionId);
        }
        catch (InvalidOperationException ex)
        {
            throw new HubException(ex.Message);
        }
    }

    /// <summary>"Последна ръка": the calls, tricks and declarations of the room's last finished deal (null before one ends).</summary>
    public DealReview? GetLastDeal()
    {
        try
        {
            return _rooms.LastDeal(Context.ConnectionId);
        }
        catch (InvalidOperationException ex)
        {
            throw new HubException(ex.Message);
        }
    }

    /// <summary>Watches a room without a seat. Group messages are public, so spectators can share the room's group.</summary>
    public async Task<RoomSyncSnapshot> Spectate(string roomCode)
    {
        RoomSyncSnapshot snapshot;
        try { snapshot = _rooms.Spectate(Context.ConnectionId, roomCode); }
        catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
        { throw new HubException(ex.Message); }

        await Groups.AddToGroupAsync(Context.ConnectionId, snapshot.Room.Code);
        await PublishRoomChanged(snapshot.Room.Code);
        return snapshot;
    }

    private async Task<bool> StopSpectating()
    {
        if (_rooms.StopSpectating(Context.ConnectionId) is not { } code) return false;
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, code);
        await PublishRoomChanged(code);
        return true;
    }

    public async Task<RoomSyncSnapshot> RejoinRoom(
    string roomCode,
    string reconnectToken)
    {
        RoomSnapshot room;
        string? previousConnectionId;

        try
        {
            (room, previousConnectionId) = _rooms.Reconnect(
                Context.ConnectionId,
                roomCode,
                reconnectToken);
        }
        catch (Exception ex) when (
            ex is ArgumentException or InvalidOperationException)
        {
            throw new HubException(ex.Message);
        }

        // Remove an older still-active connection from the group.
        if (previousConnectionId is not null &&
            previousConnectionId != Context.ConnectionId)
        {
            await Groups.RemoveFromGroupAsync(
                previousConnectionId,
                room.Code);
        }

        await Groups.AddToGroupAsync(
            Context.ConnectionId,
            room.Code);

        await Clients.Group(room.Code)
            .SendAsync("RoomUpdated", _rooms.GetSnapshot(room.Code));

        await PublishRoomChanged(room.Code);

        return _rooms.SyncRoom(Context.ConnectionId);
    }

    public async Task LeaveRoom()
    {
        if (await StopSpectating()) return;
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

            await PublishRoomChanged(snapshot.Code);
        }
        else
        {
            await Clients.Group(code)
                .SendAsync("RoomClosed");
        }
    }

    public override async Task OnDisconnectedAsync(
    Exception? exception)
    {
        await StopSpectating();
        await CancelMatch();
        var room = _rooms.Disconnect(Context.ConnectionId);

        if (room is not null)
        {
            await Clients.Group(room.Code)
                .SendAsync("RoomUpdated", room);
            await PublishRoomChanged(room.Code);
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

        await PublishRoomChanged(
            snapshots.Values.First().RoomCode);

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

        if (result.Callout is { } callout)
            await Clients.Group(callout.RoomCode).SendAsync("PlayerCalled", callout);

        await PublishRoomChanged(result.PublicState.RoomCode);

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

        await PublishRoomChanged(result.PublicState.RoomCode);

        await Clients.Caller.SendAsync("GameStateUpdated", result.PrivateSnapshot);
        await Clients.Group(result.PublicState.RoomCode).SendAsync("TrickUpdated", result.PublicState);

        foreach (var announcement in result.Announcements)
        {
            await Clients.Group(announcement.RoomCode).SendAsync("AnnouncementDeclared", announcement);
            await Clients.Group(announcement.RoomCode).SendAsync("PlayerCalled",
                new PlayerCallout(announcement.RoomCode, announcement.Seat, announcement.Kind,
                    CardCount: announcement.Cards.Count, Version: result.Version));
        }

        if (result.PublicState.BeloteAnnounced)
            await Clients.Group(result.PublicState.RoomCode).SendAsync("PlayerCalled",
                new PlayerCallout(result.PublicState.RoomCode, result.PublicState.LastPlay.Seat, "Belote",
                    Version: result.Version));

        return result.PublicState;
    }

    public async Task ReturnToLobby()
    {
        RoomSnapshot room;
        try
        {
            room = _rooms.ReturnToLobby(Context.ConnectionId);
        }
        catch (InvalidOperationException ex)
        {
            throw new HubException(ex.Message);
        }

        await PublishRoomChanged(room.Code);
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

        await Clients.Group(update.RoomCode).SendAsync("PlayerCalled",
            new PlayerCallout(update.RoomCode, update.Seat, update.Kind,
                update.Kind == "Sequence" ? update.Cards[0].Suit : null, update.Cards.Count));

        await PublishRoomChanged(update.RoomCode);

        return update;
    }

    public async Task CutDeck(int position)
    {
        string code;
        try
        {
            var snapshots = _rooms.CutDeck(Context.ConnectionId, position);
            code = snapshots.Values.First().RoomCode;
        }
        catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
        {
            throw new HubException(ex.Message);
        }
        await PublishRoomChanged(code);
    }

    public async Task DropRemaining()
    {
        var connectionId = Context.ConnectionId;
        string roomCode;
        try
        {
            roomCode = _rooms.SyncRoom(connectionId).Room.Code;
            _rooms.DropRemaining(connectionId);
        }
        catch (InvalidOperationException ex)
        {
            throw new HubException(ex.Message);
        }

        await PublishRoomChanged(roomCode);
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

    private async Task PublishRoomChanged(string roomCode)
    {
        RoomChanged update;

        try
        {
            update = _rooms.GetRoomChange(roomCode);
        }
        catch (InvalidOperationException)
        {
            return;
        }

        await Clients.Group(roomCode)
            .SendAsync("RoomChanged", update);
    }
}
