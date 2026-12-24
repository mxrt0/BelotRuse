using System.Collections.Concurrent;
using System.Security.Claims;
using Npgsql;

namespace BelotRuse.Api.Accounts;

/// <summary>One goal for a day. Game is null when every game counts. Count says how much a finished game adds.</summary>
public sealed record Challenge(string Id, string? Game, int Target, Func<MatchRecord, MatchSeat, int> Count);

/// <summary>
/// The daily goals, the same for everyone. Games with bots count, because the only reward is a streak: never rating,
/// cup points or premium. The words are in the frontend (services/challenges.ts).
/// </summary>
public static class ChallengeRules
{
    /// <summary>"Reach the last two" means something only at a table of at least this many.</summary>
    public const int FinalTable = 3;
    public const int BelotePoints = 100;

    // One a day, in this order, over and over. Never the same game three days running, also across the end of the list,
    // and not a multiple of seven long, so a weekday doesn't always bring the same goal.
    public static readonly IReadOnlyList<Challenge> All =
    [
        new("belote-win", MatchRecord.Belote, 1, Win),
        new("santase-closed", MatchRecord.Santase, 1, (_, seat) => seat.Feats.GetValueOrDefault(Feat.ClosedDeal)),
        new("two-games", null, 2, Finish),
        new("poker-final", MatchRecord.Poker, 1, (match, seat) => match.Seats.Count >= FinalTable && seat.Place <= 2 ? 1 : 0),
        new("belote-points", MatchRecord.Belote, 1, (match, seat) => seat.Team is { } team && match.Scores?[team] >= BelotePoints ? 1 : 0),
        new("santase-win", MatchRecord.Santase, 1, Win),
        new("any-win", null, 1, Win),
        new("belote-game", MatchRecord.Belote, 1, Finish),
        new("poker-win", MatchRecord.Poker, 1, Win),
        new("santase-two", MatchRecord.Santase, 2, Finish)
    ];

    private static int Win(MatchRecord match, MatchSeat seat) => seat.Place == 1 ? 1 : 0;
    private static int Finish(MatchRecord match, MatchSeat seat) => 1;

    public static Challenge For(DateOnly day) => All[day.DayNumber % All.Count];

    /// <summary>
    /// What a finished game adds for one seat. Leaving adds nothing, nor does a win handed over before it was played for;
    /// someone who stayed to the end after another player left did finish the game.
    /// </summary>
    public static int Gain(Challenge challenge, MatchRecord match, MatchSeat seat) =>
        seat.Left || (!seat.Counted && seat.Place == 1) || (challenge.Game is not null && challenge.Game != match.Game)
            ? 0 : challenge.Count(match, seat);

    /// <summary>
    /// The run of completed days up to today, and the longest one ever. Today counts once it is completed;
    /// until then yesterday's run is still alive.
    /// </summary>
    public static ChallengeStreak Streak(IEnumerable<DateOnly> completed, DateOnly today)
    {
        var (run, best, last) = (0, 0, (DateOnly?)null);
        foreach (var day in completed.Where(day => day <= today).Distinct().Order())
        {
            run = last?.AddDays(1) == day ? run + 1 : 1;
            best = Math.Max(best, run);
            last = day;
        }
        return new ChallengeStreak(last >= today.AddDays(-1) ? run : 0, best);
    }
}

public sealed record ChallengeStreak(int Current, int Best);

/// <summary>Which day it is for the challenge: a new one starts at midnight in Sofia.</summary>
public sealed class ChallengeCalendar(string timeZone = "Europe/Sofia")
{
    private readonly TimeZoneInfo _zone = TimeZoneInfo.FindSystemTimeZoneById(timeZone);

    public DateOnly Day(DateTimeOffset now) => DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(now, _zone).DateTime);

    public DateTimeOffset EndOf(DateOnly day)
    {
        var midnight = day.AddDays(1).ToDateTime(TimeOnly.MinValue);
        return new DateTimeOffset(midnight, _zone.GetUtcOffset(midnight)).ToUniversalTime();
    }
}

/// <summary>A player's day: how far they are, and their streaks.</summary>
public sealed record ChallengeProgress(int Progress, bool Completed, int Streak, int BestStreak);

/// <summary>What GET /api/challenge returns. You is null for guests.</summary>
public sealed record ChallengeView(string Id, string? Game, int Target, DateTimeOffset ServerTime, DateTimeOffset EndsAt, ChallengeProgress? You);

public sealed record CompletedChallenge(Guid UserId, string Id, int Streak);

/// <summary>One day as the player's data export shows it.</summary>
public sealed record ChallengeDay(DateOnly Day, string Challenge, int Progress, DateTimeOffset? CompletedAt);

public interface IChallengeStore
{
    /// <summary>Counts a finished game towards the day's goal and returns the players who have just completed it.</summary>
    Task<IReadOnlyList<CompletedChallenge>> Record(MatchRecord match, DateOnly day, CancellationToken cancellation);

    Task<ChallengeProgress> For(Guid userId, DateOnly today, CancellationToken cancellation);

    Task<IReadOnlyList<ChallengeDay>> History(Guid userId, CancellationToken cancellation);
}

public sealed class PostgresChallengeStore(NpgsqlDataSource database) : IChallengeStore
{
    // A completed day never changes again, so a returned row with a date was completed just now.
    // Accounts deleted during the game are skipped.
    private const string Count = """
        insert into public.daily_challenges as c (user_id, day, challenge, progress, completed_at)
        select u.id, $2, $3, least($4, $5), case when $4 >= $5 then now() end from auth.users u where u.id = $1
        on conflict (user_id, day) do update set
            progress = least(c.progress + $4, $5),
            completed_at = case when c.progress + $4 >= $5 then now() end
        where c.completed_at is null
        returning completed_at is not null
        """;

    public async Task<IReadOnlyList<CompletedChallenge>> Record(MatchRecord match, DateOnly day, CancellationToken cancellation)
    {
        var challenge = ChallengeRules.For(day);
        var gains = match.Seats.Where(seat => seat.UserId is not null)
            .Select(seat => (User: seat.UserId!.Value, Gain: ChallengeRules.Gain(challenge, match, seat))).Where(item => item.Gain > 0).ToArray();
        var completed = new List<CompletedChallenge>();
        if (gains.Length == 0) return completed;
        await using var connection = await database.OpenConnectionAsync(cancellation);
        // One transaction with the streaks: a retry after a failure must still see the day as just completed.
        await using var transaction = await connection.BeginTransactionAsync(cancellation);
        foreach (var (user, gain) in gains)
        {
            await using var command = new NpgsqlCommand(Count, connection, transaction)
            {
                Parameters = { new() { Value = user }, new() { Value = day }, new() { Value = challenge.Id }, new() { Value = gain }, new() { Value = challenge.Target } }
            };
            if (await command.ExecuteScalarAsync(cancellation) is not true) continue;
            var days = (await Days(new NpgsqlCommand(Select, connection, transaction), user, cancellation)).Where(item => item.CompletedAt is not null);
            completed.Add(new CompletedChallenge(user, challenge.Id, ChallengeRules.Streak(days.Select(item => item.Day), day).Current));
        }
        await transaction.CommitAsync(cancellation);
        return completed;
    }

    private const string Select = "select day, challenge, progress, completed_at from public.daily_challenges where user_id = $1 order by day";

    private static async Task<IReadOnlyList<ChallengeDay>> Days(NpgsqlCommand command, Guid userId, CancellationToken cancellation)
    {
        await using var _ = command;
        command.Parameters.Add(new() { Value = userId });
        var days = new List<ChallengeDay>();
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation))
            days.Add(new ChallengeDay(reader.GetFieldValue<DateOnly>(0), reader.GetString(1), reader.GetInt32(2),
                reader.IsDBNull(3) ? null : reader.GetFieldValue<DateTimeOffset>(3)));
        return days;
    }

    public Task<IReadOnlyList<ChallengeDay>> History(Guid userId, CancellationToken cancellation) =>
        Days(database.CreateCommand(Select), userId, cancellation);

    public async Task<ChallengeProgress> For(Guid userId, DateOnly today, CancellationToken cancellation) =>
        ChallengeDays.Progress(await History(userId, cancellation), today);
}

/// <summary>Keeps the days in memory, for test accounts and tests.</summary>
public sealed class InMemoryChallengeStore(TimeProvider time) : IChallengeStore
{
    private readonly ConcurrentDictionary<Guid, Dictionary<DateOnly, ChallengeDay>> _players = new();

    public Task<IReadOnlyList<CompletedChallenge>> Record(MatchRecord match, DateOnly day, CancellationToken cancellation)
    {
        var challenge = ChallengeRules.For(day);
        var completed = new List<CompletedChallenge>();
        foreach (var seat in match.Seats)
        {
            if (seat.UserId is not { } user || ChallengeRules.Gain(challenge, match, seat) is not (> 0 and var gain)) continue;
            var mine = _players.GetOrAdd(user, _ => []);
            lock (mine)
            {
                var before = mine.GetValueOrDefault(day) ?? new ChallengeDay(day, challenge.Id, 0, null);
                if (before.CompletedAt is not null) continue;
                var progress = Math.Min(before.Progress + gain, challenge.Target);
                mine[day] = before with { Progress = progress, CompletedAt = progress >= challenge.Target ? time.GetUtcNow() : null };
                if (progress >= challenge.Target)
                    completed.Add(new CompletedChallenge(user, challenge.Id, ChallengeDays.Progress([.. mine.Values], day).Streak));
            }
        }
        return Task.FromResult<IReadOnlyList<CompletedChallenge>>(completed);
    }

    public Task<IReadOnlyList<ChallengeDay>> History(Guid userId, CancellationToken cancellation)
    {
        var mine = _players.GetOrAdd(userId, _ => []);
        lock (mine) return Task.FromResult<IReadOnlyList<ChallengeDay>>([.. mine.Values.OrderBy(item => item.Day)]);
    }

    public async Task<ChallengeProgress> For(Guid userId, DateOnly today, CancellationToken cancellation) =>
        ChallengeDays.Progress(await History(userId, cancellation), today);
}

internal static class ChallengeDays
{
    public static ChallengeProgress Progress(IReadOnlyList<ChallengeDay> days, DateOnly today)
    {
        var now = days.FirstOrDefault(item => item.Day == today);
        var streak = ChallengeRules.Streak(days.Where(item => item.CompletedAt is not null).Select(item => item.Day), today);
        return new ChallengeProgress(now?.Progress ?? 0, now?.CompletedAt is not null, streak.Current, streak.Best);
    }
}

public static class ChallengeEndpoints
{
    /// <summary>Public: guests see the day's goal too. Mapped only when accounts are on, since a streak needs one.</summary>
    public static void MapChallenge(this IEndpointRouteBuilder app) =>
        app.MapGet("/api/challenge", async (ClaimsPrincipal user, IChallengeStore store, ChallengeCalendar calendar, TimeProvider time, CancellationToken cancel) =>
        {
            var now = time.GetUtcNow();
            var day = calendar.Day(now);
            var challenge = ChallengeRules.For(day);
            return new ChallengeView(challenge.Id, challenge.Game, challenge.Target, now, calendar.EndOf(day),
                AccountEndpoints.UserId(user) is { } id ? await store.For(id, day, cancel) : null);
        });
}
