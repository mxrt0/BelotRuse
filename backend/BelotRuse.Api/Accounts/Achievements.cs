using System.Collections.Concurrent;
using BelotRuse.Api.Social;
using BelotRuse.Game.Santase;
using Microsoft.AspNetCore.SignalR;
using Npgsql;

namespace BelotRuse.Api.Accounts;

/// <summary>Things a player did during one finished game, counted by the rooms while it was played.</summary>
public enum Feat
{
    /// <summary>Belote: deals in which the player's team took every trick.</summary>
    Capot,
    /// <summary>Belote: doubled or redoubled deals the player's team won.</summary>
    DoubledDeal,
    /// <summary>Santase: deals won after closing the talon.</summary>
    ClosedDeal,
    /// <summary>Poker: showdowns won with four of a kind or better.</summary>
    BigHand
}

/// <summary>
/// One achievement. Game is null when every game counts. Count says how much a finished game adds;
/// null starts the counting over (an ended winning streak).
/// </summary>
public sealed record Achievement(string Id, string? Game, int Target, Func<MatchRecord, MatchSeat, int?> Count)
{
    /// <summary>Games with bots count too. Everywhere else only games between people do, as in the profile's numbers.</summary>
    public bool WithBots { get; init; }
}

/// <summary>What GET /api/profile/achievements returns, one per achievement. The titles are in the frontend.</summary>
public sealed record AchievementView(string Id, string? Game, int Target, int Progress, DateTimeOffset? EarnedAt);

public sealed record EarnedAchievement(Guid UserId, string Id);

public static class AchievementRules
{
    public const string Cup = "cup";
    public const string CupWinner = "cup-winner";
    /// <summary>A Belote match won while the other team has fewer points than this.</summary>
    public const int RoutBelow = 50;
    public const int FullPokerTable = 6;

    // Migration 015 counts the games played before achievements existed: a change to a target there needs its own migration.
    public static readonly IReadOnlyList<Achievement> All =
    [
        new("first-game", null, 1, (_, _) => 1) { WithBots = true },
        new("first-win", null, 1, Win),
        new("streak", null, 5, (_, seat) => seat.Place == 1 ? 1 : null),
        new("regular", null, 100, (_, _) => 1),
        new(Cup, null, 1, NotFromGames),
        new(CupWinner, null, 1, NotFromGames),
        new("daily-7", null, 7, NotFromGames),
        new("daily-30", null, 30, NotFromGames),
        new("belote-10", MatchRecord.Belote, 10, Win),
        new("belote-100", MatchRecord.Belote, 100, Win),
        new("belote-capot", MatchRecord.Belote, 1, Did(Feat.Capot)),
        new("belote-doubled", MatchRecord.Belote, 5, Did(Feat.DoubledDeal)),
        new("belote-rout", MatchRecord.Belote, 1, (match, seat) => seat.Place == 1 && match.Scores?.Min() < RoutBelow ? 1 : 0),
        new("poker-1", MatchRecord.Poker, 1, Win),
        new("poker-10", MatchRecord.Poker, 10, Win),
        new("poker-table", MatchRecord.Poker, 1, (match, seat) => seat.Place == 1 && match.Seats.Count >= FullPokerTable ? 1 : 0),
        new("poker-hand", MatchRecord.Poker, 1, Did(Feat.BigHand)),
        new("santase-10", MatchRecord.Santase, 10, Win),
        new("santase-50", MatchRecord.Santase, 50, Win),
        new("santase-closed", MatchRecord.Santase, 10, Did(Feat.ClosedDeal)),
        new("santase-shutout", MatchRecord.Santase, 1, (match, seat) => seat.Place == 1 && match.Scores?.Min() == 0 && match.Scores.Max() >= SantaseMatch.WinningScore ? 1 : 0)
    ];

    /// <summary>Days in a row with the daily challenge completed (Challenges.cs).</summary>
    public static readonly IReadOnlyList<Achievement> Streaks = [.. All.Where(item => item.Id.StartsWith("daily-", StringComparison.Ordinal))];

    /// <summary>An unearned streak shows the days in a row right now, so a missed day is seen at once.</summary>
    public static IReadOnlyList<AchievementView> WithStreak(IReadOnlyList<AchievementView> views, int days) =>
        [.. views.Select(view => view.EarnedAt is null && Streaks.Any(item => item.Id == view.Id) ? view with { Progress = Math.Min(days, view.Target) } : view)];

    private static int? Win(MatchRecord match, MatchSeat seat) => seat.Place == 1 ? 1 : 0;
    private static int? NotFromGames(MatchRecord match, MatchSeat seat) => 0;
    private static Func<MatchRecord, MatchSeat, int?> Did(Feat feat) => (_, seat) => seat.Feats.GetValueOrDefault(feat);

    /// <summary>What a finished game changes for one seat: how much each achievement grows, or null to start it over.</summary>
    public static IEnumerable<(Achievement Achievement, int? Gain)> Changes(MatchRecord match, MatchSeat seat) =>
        from achievement in All
        where achievement.Game is null || achievement.Game == match.Game
        where achievement.WithBots || match.CountsFor(seat)
        // Leaving earns nothing; it only ends a winning streak.
        let gain = seat.Left ? achievement.Count(match, seat) is null ? null : 0 : achievement.Count(match, seat)
        where gain != 0
        select (achievement, gain);

    public static IReadOnlyList<AchievementView> View(IReadOnlyDictionary<string, (int Progress, DateTimeOffset? EarnedAt)> stored) =>
        All.Select(item => stored.TryGetValue(item.Id, out var row)
            ? new AchievementView(item.Id, item.Game, item.Target, row.EarnedAt is null ? row.Progress : item.Target, row.EarnedAt)
            : new AchievementView(item.Id, item.Game, item.Target, 0, null)).ToArray();
}

public interface IAchievementStore
{
    /// <summary>Counts a finished game for its signed-in players and returns what they have just earned.</summary>
    Task<IReadOnlyList<EarnedAchievement>> Record(MatchRecord match, CancellationToken cancellation);

    /// <summary>Awards a cup's top three. Safe to repeat: only new awards are returned.</summary>
    Task<IReadOnlyList<EarnedAchievement>> RecordCup(IReadOnlyList<(Guid UserId, int Place)> places, CancellationToken cancellation);

    /// <summary>Awards the daily challenge's streaks: how many days in a row a player has just reached.</summary>
    Task<IReadOnlyList<EarnedAchievement>> RecordStreak(Guid userId, int days, CancellationToken cancellation);

    Task<IReadOnlyList<AchievementView>> For(Guid userId, CancellationToken cancellation);
}

public sealed class PostgresAchievementStore(NpgsqlDataSource database) : IAchievementStore
{
    // An earned achievement never changes again, so a returned row with a date was earned just now.
    // Accounts deleted during the game are skipped.
    private const string Count = """
        insert into public.achievements as a (user_id, id, progress, earned_at)
        select u.id, $2, least($3, $4), case when $3 >= $4 then now() end from auth.users u where u.id = $1
        on conflict (user_id, id) do update set
            progress = case when $5 then 0 else least(a.progress + $3, $4) end,
            earned_at = case when not $5 and a.progress + $3 >= $4 then now() end
        where a.earned_at is null
        returning earned_at is not null
        """;

    public Task<IReadOnlyList<EarnedAchievement>> Record(MatchRecord match, CancellationToken cancellation) =>
        Write([.. from seat in match.Seats
                  where seat.UserId is not null
                  from change in AchievementRules.Changes(match, seat)
                  select (seat.UserId!.Value, change.Achievement.Id, change.Gain, change.Achievement.Target)], cancellation);

    public Task<IReadOnlyList<EarnedAchievement>> RecordCup(IReadOnlyList<(Guid UserId, int Place)> places, CancellationToken cancellation) =>
        Write([.. from place in places
                  from id in place.Place == 1 ? new[] { AchievementRules.Cup, AchievementRules.CupWinner } : [AchievementRules.Cup]
                  select (place.UserId, id, (int?)1, 1)], cancellation);

    // Only a reached streak is stored; the days so far come from the challenge itself (WithStreak).
    public Task<IReadOnlyList<EarnedAchievement>> RecordStreak(Guid userId, int days, CancellationToken cancellation) =>
        Write([.. AchievementRules.Streaks.Where(item => days >= item.Target).Select(item => (userId, item.Id, (int?)item.Target, item.Target))], cancellation);

    private async Task<IReadOnlyList<EarnedAchievement>> Write(
        IReadOnlyList<(Guid User, string Id, int? Gain, int Target)> changes, CancellationToken cancellation)
    {
        var earned = new List<EarnedAchievement>();
        if (changes.Count == 0) return earned;
        await using var connection = await database.OpenConnectionAsync(cancellation);
        await using var transaction = await connection.BeginTransactionAsync(cancellation);
        await using (var batch = new NpgsqlBatch(connection, transaction))
        {
            foreach (var (user, id, gain, target) in changes)
                batch.BatchCommands.Add(new NpgsqlBatchCommand(Count)
                {
                    Parameters =
                    {
                        new() { Value = user }, new() { Value = id }, new() { Value = gain ?? 0 },
                        new() { Value = target }, new() { Value = gain is null }
                    }
                });
            await using var reader = await batch.ExecuteReaderAsync(cancellation);
            foreach (var (user, id, _, _) in changes)
            {
                if (await reader.ReadAsync(cancellation) && reader.GetBoolean(0)) earned.Add(new EarnedAchievement(user, id));
                await reader.NextResultAsync(cancellation);
            }
        }
        await transaction.CommitAsync(cancellation);
        return earned;
    }

    public async Task<IReadOnlyList<AchievementView>> For(Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("select id, progress, earned_at from public.achievements where user_id = $1");
        command.Parameters.Add(new() { Value = userId });
        var stored = new Dictionary<string, (int, DateTimeOffset?)>();
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation))
            stored[reader.GetString(0)] = (reader.GetInt32(1), reader.IsDBNull(2) ? null : reader.GetFieldValue<DateTimeOffset>(2));
        return AchievementRules.View(stored);
    }
}

/// <summary>Keeps achievements in memory, for test accounts and tests.</summary>
public sealed class InMemoryAchievementStore(TimeProvider time) : IAchievementStore
{
    private readonly ConcurrentDictionary<Guid, Dictionary<string, (int Progress, DateTimeOffset? EarnedAt)>> _players = new();

    public Task<IReadOnlyList<EarnedAchievement>> Record(MatchRecord match, CancellationToken cancellation) =>
        Task.FromResult<IReadOnlyList<EarnedAchievement>>([.. from seat in match.Seats
            where seat.UserId is not null
            from change in AchievementRules.Changes(match, seat)
            where Add(seat.UserId!.Value, change.Achievement.Id, change.Gain, change.Achievement.Target)
            select new EarnedAchievement(seat.UserId!.Value, change.Achievement.Id)]);

    public Task<IReadOnlyList<EarnedAchievement>> RecordCup(IReadOnlyList<(Guid UserId, int Place)> places, CancellationToken cancellation) =>
        Task.FromResult<IReadOnlyList<EarnedAchievement>>([.. from place in places
            from id in place.Place == 1 ? new[] { AchievementRules.Cup, AchievementRules.CupWinner } : [AchievementRules.Cup]
            where Add(place.UserId, id, 1, 1)
            select new EarnedAchievement(place.UserId, id)]);

    public Task<IReadOnlyList<EarnedAchievement>> RecordStreak(Guid userId, int days, CancellationToken cancellation) =>
        Task.FromResult<IReadOnlyList<EarnedAchievement>>([.. AchievementRules.Streaks
            .Where(item => days >= item.Target && Add(userId, item.Id, item.Target, item.Target)).Select(item => new EarnedAchievement(userId, item.Id))]);

    public Task<IReadOnlyList<AchievementView>> For(Guid userId, CancellationToken cancellation)
    {
        var mine = _players.GetOrAdd(userId, _ => []);
        lock (mine) return Task.FromResult(AchievementRules.View(mine));
    }

    private bool Add(Guid user, string id, int? gain, int target)
    {
        var mine = _players.GetOrAdd(user, _ => []);
        lock (mine)
        {
            var (progress, earnedAt) = mine.GetValueOrDefault(id);
            if (earnedAt is not null) return false;
            progress = gain is { } more ? Math.Min(progress + more, target) : 0;
            var earned = progress >= target;
            mine[id] = (progress, earned ? time.GetUtcNow() : null);
            return earned;
        }
    }
}

/// <summary>Tells a player's open tabs what they have just earned. Someone offline finds it in their profile.</summary>
public interface IAchievementNotifier
{
    Task Tell(IReadOnlyList<EarnedAchievement> earned);

    /// <summary>The day's challenge is done; the streak includes today.</summary>
    Task Tell(CompletedChallenge completed);
}

/// <summary>Presence is looked up when needed: it depends on the rooms, which depend on the match recorder that uses this.</summary>
public sealed class AchievementNotifier(IHubContext<SocialHub> hub, IServiceProvider services, ILogger<AchievementNotifier> logger) : IAchievementNotifier
{
    public async Task Tell(IReadOnlyList<EarnedAchievement> earned)
    {
        foreach (var player in earned.GroupBy(item => item.UserId))
            await Send(player.Key, "AchievementsEarned", player.Select(item => item.Id).ToArray());
    }

    public Task Tell(CompletedChallenge completed) => Send(completed.UserId, "ChallengeCompleted", new { completed.Id, completed.Streak });

    private async Task Send(Guid userId, string message, object content)
    {
        try
        {
            if (services.GetRequiredService<Presence>().Connections(userId) is { Count: > 0 } connections)
                await hub.Clients.Clients(connections).SendAsync(message, content);
        }
        catch (Exception error)
        {
            logger.LogWarning(error, "Could not send {Message}.", message);
        }
    }
}
