using BelotRuse.Api.Hubs;
using Microsoft.AspNetCore.SignalR;

namespace BelotRuse.Api.Rooms;

public sealed class ActionTimerService(RoomManager rooms, IHubContext<BelotHub> hub,
    ILogger<ActionTimerService> logger) : BackgroundService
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
                    foreach (var update in rooms.ProcessExpiredActions())
                    {
                        if (update.Callout is { } callout)
                            await hub.Clients.Group(update.Change.RoomCode).SendAsync("PlayerCalled", callout, stoppingToken);
                        foreach (var declaration in update.AdditionalCallouts)
                            await hub.Clients.Group(update.Change.RoomCode).SendAsync("PlayerCalled", declaration, stoppingToken);
                        await hub.Clients.Group(update.Change.RoomCode).SendAsync("RoomChanged", update.Change, stoppingToken);
                    }
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    logger.LogError(ex, "Could not process expired player actions.");
                }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { }
    }
}
