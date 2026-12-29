using BelotRuse.Api.Accounts;
using BelotRuse.Api.Rooms;
using Microsoft.AspNetCore.SignalR;

namespace BelotRuse.Api.Poker;

public sealed class PokerHub(PokerRooms rooms, IPlayerAccounts accounts, TableChat chat, RoomQuota quota, ClientAddress addresses) : Hub
{
    /// <summary>
    /// A signed-in player sends their access token after joining. The server links the seat to the account,
    /// for the photo and the saved results.
    /// </summary>
    public async Task ShowPhoto(string? accessToken)
    {
        var account = await accounts.Identify(accessToken);
        await Execute(() => rooms.SetAccount(Context.ConnectionId, account));
    }

    /// <summary>Sends a line of table chat. Only seated players write; everyone at the table and every spectator reads it.</summary>
    public async Task SendChat(string text)
    {
        ChatMessage message;
        string code;
        try
        {
            var sender = rooms.ChatSender(Context.ConnectionId);
            code = sender.Code;
            message = chat.Post("poker", sender.Code, sender.Seat, sender.Name, text);
        }
        catch (InvalidOperationException error) { throw new HubException(error.Message); }
        await Clients.Clients(rooms.ViewerConnections(code)).SendAsync("ChatMessage", message);
    }

    /// <summary>The table's recent chat, for a player or spectator who just arrived or reconnected.</summary>
    public IReadOnlyList<ChatMessage> GetChat()
    {
        try { return chat.Log("poker", rooms.ChatRoom(Context.ConnectionId)); }
        catch (InvalidOperationException error) { throw new HubException(error.Message); }
    }

    public Task<PokerSession> CreateRoom(string name) => Connect(() =>
        quota.Create(addresses.Of(Context.GetHttpContext()), "poker", () => rooms.Create(Context.ConnectionId, name), session => session.Snapshot.Code));
    public Task<PokerSession> JoinRoom(string code, string name) => Connect(() => rooms.Join(Context.ConnectionId, code, name));
    public async Task<PokerSnapshot> Spectate(string code)
    {
        PokerSnapshot snapshot;
        try { snapshot = rooms.Spectate(Context.ConnectionId, code); }
        catch (InvalidOperationException error) { throw new HubException(error.Message); }
        await Publish(snapshot.Code);
        return snapshot;
    }
    public Task<PokerSession> RejoinRoom(string code, string token) => Connect(() => rooms.Rejoin(Context.ConnectionId, code, token));
    public PokerSnapshot SyncRoom()
    {
        try { return rooms.Sync(Context.ConnectionId); }
        catch (InvalidOperationException error) { throw new HubException(error.Message); }
    }
    public Task Configure(int startingChips, int smallBlind) =>
        Execute(() => rooms.Configure(Context.ConnectionId, startingChips, smallBlind));
    public Task SetListing(bool isPublic, string? name) => Execute(() => rooms.SetListing(Context.ConnectionId, isPublic, name));
    // Callable before joining a room; the entry screen polls it.
    public IReadOnlyList<PublicRoomView> ListPublicRooms() => rooms.ListPublic();
    public Task SetVariant(string variant) => Execute(() => rooms.SetVariant(Context.ConnectionId, variant));
    public Task StartGame() => Execute(() => rooms.Start(Context.ConnectionId));
    public Task RemovePlayer(int seat) => Execute(() => rooms.RemoveDisconnectedPlayer(Context.ConnectionId, seat));
    public Task SetBot(int seat, bool enabled) => Execute(() => rooms.SetBot(Context.ConnectionId, seat, enabled));
    public Task FillWithBots() => Execute(() => rooms.FillWithBots(Context.ConnectionId));
    public Task Act(string action, int amount = 0) => Execute(() => rooms.Act(Context.ConnectionId, action, amount));
    public Task Rematch() => Execute(() => rooms.Rematch(Context.ConnectionId));
    public Task StartWithout() => Execute(() => rooms.StartWithout(Context.ConnectionId));
    public Task ReturnToLobby() => Execute(() => rooms.ReturnToLobby(Context.ConnectionId));
    public async Task LeaveRoom()
    {
        if (rooms.StopSpectating(Context.ConnectionId) is { } watched)
        {
            await Publish(watched);
            return;
        }
        var code = rooms.Disconnect(Context.ConnectionId, leave: true);
        if (code is not null) await Publish(code);
    }
    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        if (rooms.StopSpectating(Context.ConnectionId) is { } watched) await Publish(watched);
        var code = rooms.Disconnect(Context.ConnectionId);
        if (code is not null) await Publish(code);
        await base.OnDisconnectedAsync(exception);
    }

    private async Task<PokerSession> Connect(Func<PokerSession> action)
    {
        PokerSession session;
        try { session = action(); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException)
        { throw new HubException(error.Message); }
        await Publish(session.Snapshot.Code);
        return session;
    }
    private async Task Execute(Func<string> action)
    {
        string code;
        try { code = action(); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException)
        { throw new HubException(error.Message); }
        await Publish(code);
    }
    private async Task Publish(string code)
    {
        foreach (var (connection, snapshot) in rooms.Views(code))
            await Clients.Client(connection).SendAsync("PokerChanged", snapshot);
    }
}

public sealed class PokerTimerService(PokerRooms rooms, IHubContext<PokerHub> hub,
    ILogger<PokerTimerService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(250));
        try
        {
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                try
                {
                    foreach (var code in rooms.Tick())
                        foreach (var (connection, snapshot) in rooms.Views(code))
                            await hub.Clients.Client(connection).SendAsync("PokerChanged", snapshot, stoppingToken);
                }
                catch (Exception error) when (error is not OperationCanceledException)
                { logger.LogError(error, "Could not process poker action timers."); }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { }
    }
}
