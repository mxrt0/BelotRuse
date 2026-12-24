using System.Collections.Concurrent;
using System.Security.Claims;
using BelotRuse.Api.Accounts;

namespace BelotRuse.Api.Cups;

public sealed record CupTime(string Id, DateTimeOffset StartsAt, DateTimeOffset EndsAt);

/// <summary>One standings row as clients see it: never the account id.</summary>
public sealed record CupRow(int Place, string Name, string? Avatar, string? Color, string? Photo, int Points, int Games, int Wins, bool IsYou)
{
    /// <summary>The address of their page.</summary>
    public Guid? PlayerId { get; init; }
}

/// <summary>A game's cup as the home page and #/cups show it.</summary>
public sealed record CupGameView(string Game, CupTime? Current, CupTime? Next, CupTime? Previous,
    IReadOnlyList<CupRow> Standings, CupRow? You, IReadOnlyList<CupRow> Winners);

public sealed record CupsView(bool Enabled, DateTimeOffset ServerTime, IReadOnlyList<CupGameView> Games);

/// <summary>
/// Reads standings for the API with a short cache, so a page that polls every 10 s costs one query per cup,
/// however many people watch it.
/// </summary>
public sealed class CupBoard(ICupStore store, CupSchedule schedule, TimeProvider time, IProfileStore? profiles = null)
{
    public const int Size = 20;
    private static readonly TimeSpan Lifetime = TimeSpan.FromSeconds(10);
    private readonly ConcurrentDictionary<string, (DateTimeOffset At, IReadOnlyList<CupStanding> Rows)> _cache = new();

    public async Task<CupsView> Get(Guid? viewer, CancellationToken cancellation)
    {
        var now = time.GetUtcNow();
        if (!schedule.Options.Enabled) return new CupsView(false, now, []);
        var games = new List<CupGameView>();
        foreach (var game in CupSchedule.Games.Order())
        {
            if (schedule.Options.Slots.All(slot => slot.Game != game)) continue;
            var current = schedule.Open(game, now);
            var previous = schedule.Previous(game, now);
            // While no cup is open, the board shows the last one.
            var shown = current ?? previous;
            var rows = shown is null ? [] : await Rows(shown.Id, cancellation);
            var you = shown is not null && viewer is { } id
                ? rows.FirstOrDefault(row => row.UserId == id) ?? await store.Standing(shown.Id, id, cancellation)
                : null;
            var winners = previous is null ? [] : (await Rows(previous.Id, cancellation)).Where(row => row.Points > 0).Take(3);
            games.Add(new CupGameView(game, Time(current), Time(schedule.Next(game, now)), Time(previous),
                rows.Select(row => View(row, viewer)).ToArray(), you is null ? null : View(you, viewer),
                winners.Select(row => View(row, viewer)).ToArray()));
        }
        return new CupsView(true, now, games);
    }

    private async Task<IReadOnlyList<CupStanding>> Rows(string cupId, CancellationToken cancellation)
    {
        var now = time.GetUtcNow();
        if (_cache.TryGetValue(cupId, out var cached) && now - cached.At < Lifetime) return cached.Rows;
        var rows = await store.Standings(cupId, Size, cancellation);
        if (profiles is not null)
        {
            var pages = await profiles.PublicIds([.. rows.Select(row => row.UserId)], cancellation);
            rows = [.. rows.Select(row => row with { PublicId = pages.TryGetValue(row.UserId, out var page) ? page : null })];
        }
        _cache[cupId] = (now, rows);
        return rows;
    }

    private static CupTime? Time(CupWindow? window) => window is null ? null : new(window.Id, window.StartsAt, window.EndsAt);

    private static CupRow View(CupStanding row, Guid? viewer) =>
        new(row.Place, row.Name, row.Avatar, row.Color, row.Photo, row.Points, row.Games, row.Wins, row.UserId == viewer) { PlayerId = row.PublicId };
}

/// <summary>Gives each finished cup's top three their trophies once its games have had time to finish.</summary>
public sealed class CupFinalizer(ICupStore store, CupSchedule schedule, TimeProvider time, ILogger<CupFinalizer> logger,
    IAchievementStore? achievements = null, IAchievementNotifier? notifier = null) : BackgroundService
{
    private readonly HashSet<string> _done = [];

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1), time);
        do
        {
            try { await FinalizeDue(stoppingToken); }
            catch (Exception error) when (error is not OperationCanceledException)
            {
                logger.LogWarning(error, "Could not finalize cups.");
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    /// <summary>Finalizes every cup that closed in the last two weeks and whose games have had time to finish.</summary>
    public async Task FinalizeDue(CancellationToken cancellation)
    {
        var now = time.GetUtcNow();
        var cutoff = now.AddMinutes(-schedule.Options.FinishMinutes);
        foreach (var game in CupSchedule.Games)
            foreach (var cup in schedule.Windows(game, now.AddDays(-14), now).Where(cup => cup.EndsAt <= cutoff))
            {
                if (_done.Contains(cup.Id)) continue;
                if (await store.Finalize(cup, cancellation)) logger.LogInformation("Cup {Cup} is final.", cup.Id);
                // Repeated for recent cups after a restart, in case the server stopped between the two; only new awards come back.
                if (achievements is not null && await achievements.RecordCup(await store.Winners(cup.Id, cancellation), cancellation) is { Count: > 0 } earned
                    && notifier is not null) await notifier.Tell(earned);
                _done.Add(cup.Id);
            }
    }
}

public static class CupEndpoints
{
    public static void MapCups(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/cups", async (ClaimsPrincipal user, IServiceProvider services, CupSchedule schedule, TimeProvider time, CancellationToken cancel) =>
            services.GetService<CupBoard>() is { } board
                ? Results.Ok(await board.Get(AccountEndpoints.UserId(user), cancel))
                // Cups need accounts: without them the site is guest-only and has no cups.
                : Results.Ok(new CupsView(false, time.GetUtcNow(), [])));
        // The signed-in player's trophies, for the profile page.
        app.MapGet("/api/cups/trophies", async (ClaimsPrincipal user, IServiceProvider services, CancellationToken cancel) =>
            AccountEndpoints.UserId(user) is { } id && services.GetService<ICupStore>() is { } store
                ? Results.Ok(await store.Awards(id, cancel))
                : Results.Unauthorized());
    }
}
