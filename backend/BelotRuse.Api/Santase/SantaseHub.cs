using BelotRuse.Api.Accounts;
using BelotRuse.Api.Rooms;
using BelotRuse.Api.Social;
using Microsoft.AspNetCore.SignalR;

namespace BelotRuse.Api.Santase;

/// <summary>
/// Santase tables. Like poker, every change pushes each viewer their own snapshot ("SantaseChanged"):
/// a seated player sees their hand, a spectator sees none.
/// </summary>
public sealed class SantaseHub(SantaseRooms rooms, IPlayerAccounts accounts, BlockList blocks, IServiceProvider services,
    RoomQuota quota, ClientAddress addresses) : Hub
{
    public const string Path = "/hubs/santase";

    /// <summary>A signed-in player sends their access token after joining; the server links the seat to the account.</summary>
    public async Task ShowPhoto(string? accessToken)
    {
        var account = await accounts.Identify(accessToken);
        // Loaded first, so the snapshot this change pushes already mutes anyone this player blocked.
        if (account is not null) await blocks.Load(account.UserId, Context.ConnectionAborted);
        await Execute(() => rooms.SetAccount(Context.ConnectionId, account));
    }

    public Task<SantaseSession> CreateRoom(string name) => Connect(() =>
        quota.Create(addresses.Of(Context.GetHttpContext()), "santase", () => rooms.Create(Context.ConnectionId, name), session => session.Snapshot.Code));
    public Task<SantaseSession> JoinRoom(string code, string name) => Connect(() => rooms.Join(Context.ConnectionId, code, name));
    public Task<SantaseSession> RejoinRoom(string code, string token) => Connect(() => rooms.Rejoin(Context.ConnectionId, code, token));

    public async Task<SantaseSnapshot> Spectate(string code)
    {
        SantaseSnapshot snapshot;
        try { snapshot = rooms.Spectate(Context.ConnectionId, code); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException) { throw new HubException(error.Message); }
        await Publish(snapshot.Code);
        return snapshot;
    }

    public SantaseSnapshot SyncRoom()
    {
        try { return rooms.Sync(Context.ConnectionId); }
        catch (InvalidOperationException error) { throw new HubException(error.Message); }
    }

    // Callable before joining a room; the entry screen polls it.
    public IReadOnlyList<PublicRoomView> ListPublicRooms() => rooms.ListPublic();
    public Task SetListing(bool isPublic, string? name) => Execute(() => rooms.SetListing(Context.ConnectionId, isPublic, name));
    public Task SetTurnTimer(int seconds) => Execute(() => rooms.SetTurnTimer(Context.ConnectionId, seconds));
    public Task SetBot(bool enabled, string? level = null) => Execute(() => rooms.SetBot(Context.ConnectionId, enabled, level));
    public Task RemovePlayer() => Execute(() => rooms.RemovePlayer(Context.ConnectionId));
    public Task StartGame() => Execute(() => rooms.Start(Context.ConnectionId));
    public Task Act(string kind, string? suit = null, string? rank = null) =>
        Execute(() => rooms.Act(Context.ConnectionId, kind, suit, rank));
    public Task NextDeal() => Execute(() => rooms.NextDeal(Context.ConnectionId));
    public Task Rematch() => Execute(() => rooms.Rematch(Context.ConnectionId));
    public Task ReturnToLobby() => Execute(() => rooms.ReturnToLobby(Context.ConnectionId));

    /// <summary>Blocks your opponent (both signed in). The match goes on; their reactions are hidden from you from now on.</summary>
    public async Task Block(int seat)
    {
        (Guid Me, Guid Other) target;
        try { target = rooms.AccountTarget(Context.ConnectionId, seat); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException) { throw new HubException(error.Message); }
        await BlockEndpoints.Apply(target.Me, target.Other, blocks, services.GetService<IFriendStore>(),
            services.GetService<SocialNotifier>(), Context.ConnectionAborted);
        // Each viewer's snapshot carries their own muted seats, so the blocker's view updates at once.
        if (rooms.RoomOf(Context.ConnectionId) is { } code) await Publish(code);
    }

    public async Task Report(int seat, string reason)
    {
        (Guid Me, Guid Other) target;
        try { ReportRules.Validate(reason); target = rooms.AccountTarget(Context.ConnectionId, seat); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException) { throw new HubException(error.Message); }
        if (await services.GetRequiredService<IReportStore>().Add(target.Me, target.Other, "santase", reason, Context.ConnectionAborted)
            == ReportResult.LimitReached)
            throw new HubException(ReportRules.LimitReached);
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
            message = services.GetRequiredService<TableChat>().Post("santase", sender.Code, sender.Seat, sender.Name, text);
        }
        catch (InvalidOperationException error) { throw new HubException(error.Message); }
        await Clients.Clients(rooms.ViewerConnections(code)).SendAsync("ChatMessage", message);
    }

    /// <summary>The table's recent chat, for a player or spectator who just arrived or reconnected.</summary>
    public IReadOnlyList<ChatMessage> GetChat()
    {
        try { return services.GetRequiredService<TableChat>().Log("santase", rooms.ChatRoom(Context.ConnectionId)); }
        catch (InvalidOperationException error) { throw new HubException(error.Message); }
    }

    public async Task SendReaction(string reaction)
    {
        (string Code, SantaseReaction Reaction) sent;
        try { sent = rooms.SendReaction(Context.ConnectionId, reaction); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException) { throw new HubException(error.Message); }
        // Reactions are public: everyone at the table and every spectator sees them.
        var connections = rooms.Views(sent.Code).Select(view => view.Connection).ToArray();
        await Clients.Clients(connections).SendAsync("Reaction", sent.Reaction);
    }

    /// <summary>Joins quick match. A signed-in player sends their token so nobody they blocked, or who blocked them, is their opponent.</summary>
    public async Task<QuickQueueStatus> FindMatch(string name, string? accessToken)
    {
        var account = await accounts.Identify(accessToken);
        if (account is not null) await blocks.Load(account.UserId, Context.ConnectionAborted);
        QuickQueueStatus status;
        try { status = rooms.FindMatch(Context.ConnectionId, account?.Name ?? name, account?.UserId); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException) { throw new HubException(error.Message); }
        await SantaseMessages.SendQueue(Clients, rooms);
        return status;
    }

    /// <summary>Joins the open Santase cup: signed-in players only, paired with another cup player or a bot.</summary>
    public async Task<QuickQueueStatus> FindCupMatch(string name, string? accessToken)
    {
        var account = await accounts.Identify(accessToken)
            ?? throw new HubException("Влез в профила си, за да играеш в купата.");
        var cup = services.GetRequiredService<Cups.CupSchedule>().Open("santase", services.GetRequiredService<TimeProvider>().GetUtcNow())
            ?? throw new HubException("Купата не е отворена в момента.");
        await blocks.Load(account.UserId, Context.ConnectionAborted);
        QuickQueueStatus status;
        try { status = rooms.FindCupMatch(Context.ConnectionId, account.Name ?? name, account.UserId, cup); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException) { throw new HubException(error.Message); }
        await SantaseMessages.SendQueue(Clients, rooms);
        return status;
    }

    /// <summary>Joins a private league's queue: paired only with another member, never a bot.</summary>
    public async Task<QuickQueueStatus> FindLeagueMatch(string code, string name, string? accessToken)
    {
        var account = await accounts.Identify(accessToken)
            ?? throw new HubException("Влез в профила си, за да играеш в лигата.");
        var (season, error) = await Leagues.LeaguePlay.Season(services, code, "santase", account.UserId, Context.ConnectionAborted);
        if (season is null) throw new HubException(error);
        await blocks.Load(account.UserId, Context.ConnectionAborted);
        QuickQueueStatus status;
        try { status = rooms.FindCupMatch(Context.ConnectionId, account.Name ?? name, account.UserId, season); }
        catch (Exception failure) when (failure is ArgumentException or InvalidOperationException) { throw new HubException(failure.Message); }
        await SantaseMessages.SendQueue(Clients, rooms);
        return status;
    }

    public async Task CancelMatch()
    {
        if (rooms.CancelMatch(Context.ConnectionId)) await SantaseMessages.SendQueue(Clients, rooms);
    }

    public async Task LeaveRoom()
    {
        if (rooms.StopSpectating(Context.ConnectionId) is { } watched)
        {
            await Publish(watched);
            return;
        }
        if (rooms.Disconnect(Context.ConnectionId, leave: true) is { } code) await Publish(code);
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        var queued = rooms.CancelMatch(Context.ConnectionId);
        if (rooms.StopSpectating(Context.ConnectionId) is { } watched) await Publish(watched);
        if (rooms.Disconnect(Context.ConnectionId) is { } code) await Publish(code);
        if (queued) await SantaseMessages.SendQueue(Clients, rooms);
        await base.OnDisconnectedAsync(exception);
    }

    private async Task<SantaseSession> Connect(Func<SantaseSession> action)
    {
        SantaseSession session;
        try { session = action(); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException) { throw new HubException(error.Message); }
        await Publish(session.Snapshot.Code);
        return session;
    }

    private async Task Execute(Func<string> action)
    {
        string code;
        try { code = action(); }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException) { throw new HubException(error.Message); }
        await Publish(code);
    }

    private Task Publish(string code) => SantaseMessages.Publish(Clients, rooms, code);
}

public static class SantaseMessages
{
    public static async Task Publish(IHubClients<IClientProxy> clients, SantaseRooms rooms, string code, CancellationToken cancel = default)
    {
        foreach (var (connection, snapshot) in rooms.Views(code))
            await clients.Client(connection).SendAsync("SantaseChanged", snapshot, cancel);
    }

    /// <summary>Tells everyone waiting for a quick match how many are waiting and when a bot fills the seat.</summary>
    public static async Task SendQueue(IHubClients<IClientProxy> clients, SantaseRooms rooms, CancellationToken cancel = default)
    {
        var waiting = rooms.QueuedConnections();
        if (waiting.Count > 0) await clients.Clients(waiting).SendAsync("QueueChanged", rooms.QueueStatus(), cancel);
    }
}

/// <summary>Every 250 ms: bot moves, turn timeouts, the pause between deals, room expiry and quick matches.</summary>
public sealed class SantaseTimerService(SantaseRooms rooms, IHubContext<SantaseHub> hub, ILogger<SantaseTimerService> logger)
    : BackgroundService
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
                        await SantaseMessages.Publish(hub.Clients, rooms, code, stoppingToken);
                    var found = rooms.ProcessQuickMatches();
                    foreach (var match in found)
                        foreach (var (connection, session) in match.Sessions)
                            await hub.Clients.Client(connection).SendAsync("MatchFound", session, stoppingToken);
                    if (found.Count > 0) await SantaseMessages.SendQueue(hub.Clients, rooms, stoppingToken);
                }
                catch (Exception error) when (error is not OperationCanceledException)
                { logger.LogError(error, "Could not process Santase timers."); }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { }
    }
}
