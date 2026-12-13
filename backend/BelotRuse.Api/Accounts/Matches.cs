using System.Collections.Concurrent;
using System.Text.Json;
using System.Threading.Channels;
using Npgsql;

namespace BelotRuse.Api.Accounts;

/// <summary>One seat of a finished game. Place 1 wins; in Belote both winners share place 1.</summary>
public sealed record MatchSeat(int Seat, Guid? UserId, string Name, bool IsBot, int? Team, int Place);

/// <summary>A finished Belote match or poker tournament, built inside the room lock.</summary>
public sealed record MatchRecord(string Game, bool HasBots, IReadOnlyList<MatchSeat> Seats, IReadOnlyList<int>? Scores = null)
{
    public const string Belote = "belote";
    public const string Poker = "poker";

    /// <summary>Only games with a signed-in player are worth saving.</summary>
    public bool HasAccounts => Seats.Any(seat => seat.UserId is not null);

    /// <summary>Keeps each account on one seat only, so a player in two tabs is counted once.</summary>
    public static IReadOnlyList<MatchSeat> Distinct(IEnumerable<MatchSeat> seats)
    {
        var seen = new HashSet<Guid>();
        return seats.Select(seat => seat.UserId is { } id && !seen.Add(id) ? seat with { UserId = null } : seat).ToArray();
    }
}

public sealed record MatchStats(int Played, int Wins);
public sealed record RecentPlayer(string Name, int? Team, int Place, bool IsBot, bool IsYou);
public sealed record RecentMatch(string Game, DateTimeOffset FinishedAt, bool HasBots, int Place,
    IReadOnlyList<int>? Scores, IReadOnlyList<RecentPlayer> Players);
/// <summary>What GET /api/profile/stats returns. Games with bots appear in Recent but never count in the totals.</summary>
public sealed record StatsView(MatchStats Belote, MatchStats Poker, IReadOnlyList<RecentMatch> Recent);

public interface IMatchRecorder
{
    /// <summary>Queues a finished game. Never blocks and never throws: the rooms call it under their lock.</summary>
    void Record(MatchRecord match);
}

/// <summary>Used when accounts are off.</summary>
public sealed class NoMatchRecorder : IMatchRecorder
{
    public void Record(MatchRecord match) { }
}

/// <summary>Saves finished games in the background, so a game never waits on the database.</summary>
public sealed class QueuedMatchRecorder(IMatchStore store, ILogger<QueuedMatchRecorder> logger) : BackgroundService, IMatchRecorder
{
    private readonly Channel<MatchRecord> _queue = Channel.CreateBounded<MatchRecord>(
        new BoundedChannelOptions(1000) { FullMode = BoundedChannelFullMode.DropOldest, SingleReader = true });

    public void Record(MatchRecord match)
    {
        if (match.HasAccounts) _queue.Writer.TryWrite(match);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var match in _queue.Reader.ReadAllAsync(stoppingToken))
        {
            for (var attempt = 1; ; attempt++)
            {
                try
                {
                    await store.Save(match, stoppingToken);
                    break;
                }
                catch (Exception error) when (error is not OperationCanceledException)
                {
                    if (attempt == 3)
                    {
                        logger.LogError(error, "Could not save a finished {Game} game.", match.Game);
                        break;
                    }
                    await Task.Delay(TimeSpan.FromSeconds(5 * attempt), stoppingToken);
                }
            }
        }
    }
}

public interface IMatchStore
{
    Task Save(MatchRecord match, CancellationToken cancellation);
    Task<StatsView> Stats(Guid userId, int recent, CancellationToken cancellation);
}

public sealed class PostgresMatchStore(NpgsqlDataSource database) : IMatchStore
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public async Task Save(MatchRecord match, CancellationToken cancellation)
    {
        await using var connection = await database.OpenConnectionAsync(cancellation);
        await using var transaction = await connection.BeginTransactionAsync(cancellation);
        await using var insert = new NpgsqlCommand(
            "insert into public.matches (game, has_bots, summary) values ($1, $2, $3::jsonb) returning id", connection, transaction)
        {
            Parameters =
            {
                new() { Value = match.Game },
                new() { Value = match.HasBots },
                new() { Value = JsonSerializer.Serialize(new { scores = match.Scores }, Json) }
            }
        };
        var id = (long)(await insert.ExecuteScalarAsync(cancellation))!;

        await using var batch = new NpgsqlBatch(connection, transaction);
        foreach (var seat in match.Seats)
            batch.BatchCommands.Add(new NpgsqlBatchCommand(
                "insert into public.match_players (match_id, seat, user_id, name, is_bot, team, place) values ($1, $2, $3, $4, $5, $6, $7)")
            {
                Parameters =
                {
                    new() { Value = id },
                    new() { Value = (short)seat.Seat },
                    new() { Value = (object?)seat.UserId ?? DBNull.Value },
                    new() { Value = seat.Name },
                    new() { Value = seat.IsBot },
                    new() { Value = seat.Team is { } team ? (short)team : DBNull.Value },
                    new() { Value = (short)seat.Place }
                }
            });
        await batch.ExecuteNonQueryAsync(cancellation);
        await transaction.CommitAsync(cancellation);
    }

    public async Task<StatsView> Stats(Guid userId, int recent, CancellationToken cancellation)
    {
        await using var batch = database.CreateBatch();
        batch.BatchCommands.Add(new NpgsqlBatchCommand("""
            select m.game, count(*), count(*) filter (where p.place = 1)
            from public.match_players p join public.matches m on m.id = p.match_id
            where p.user_id = $1 and not m.has_bots
            group by m.game
            """) { Parameters = { new() { Value = userId } } });
        batch.BatchCommands.Add(new NpgsqlBatchCommand("""
            select m.game, m.finished_at, m.has_bots, p.place, m.summary::text,
                (select json_agg(json_build_object('name', o.name, 'team', o.team, 'place', o.place, 'isBot', o.is_bot,
                        'isYou', o.seat = p.seat) order by o.place, o.seat)
                 from public.match_players o where o.match_id = m.id)::text
            from public.match_players p join public.matches m on m.id = p.match_id
            where p.user_id = $1
            order by m.finished_at desc
            limit $2
            """) { Parameters = { new() { Value = userId }, new() { Value = recent } } });

        await using var reader = await batch.ExecuteReaderAsync(cancellation);
        var totals = new Dictionary<string, MatchStats>();
        while (await reader.ReadAsync(cancellation))
            totals[reader.GetString(0)] = new MatchStats((int)reader.GetInt64(1), (int)reader.GetInt64(2));

        await reader.NextResultAsync(cancellation);
        var matches = new List<RecentMatch>();
        while (await reader.ReadAsync(cancellation))
        {
            var summary = JsonSerializer.Deserialize<Summary>(reader.GetString(4), Json);
            matches.Add(new RecentMatch(reader.GetString(0), reader.GetFieldValue<DateTimeOffset>(1), reader.GetBoolean(2),
                reader.GetInt16(3), summary?.Scores,
                JsonSerializer.Deserialize<RecentPlayer[]>(reader.GetString(5), Json) ?? []));
        }

        return new StatsView(totals.GetValueOrDefault(MatchRecord.Belote, new(0, 0)),
            totals.GetValueOrDefault(MatchRecord.Poker, new(0, 0)), matches);
    }

    private sealed record Summary(int[]? Scores);
}

/// <summary>Keeps finished games in memory. Used by tests.</summary>
public sealed class InMemoryMatchStore : IMatchStore
{
    private readonly ConcurrentQueue<(MatchRecord Match, DateTimeOffset FinishedAt)> _matches = new();

    public IReadOnlyList<MatchRecord> Saved => _matches.Select(item => item.Match).ToArray();

    public Task Save(MatchRecord match, CancellationToken cancellation)
    {
        _matches.Enqueue((match, DateTimeOffset.UtcNow));
        return Task.CompletedTask;
    }

    public Task<StatsView> Stats(Guid userId, int recent, CancellationToken cancellation)
    {
        var mine = _matches
            .Select(item => (item.Match, item.FinishedAt, Seat: item.Match.Seats.FirstOrDefault(seat => seat.UserId == userId)))
            .Where(item => item.Seat is not null)
            .ToArray();
        MatchStats Totals(string game)
        {
            var counted = mine.Where(item => item.Match.Game == game && !item.Match.HasBots).ToArray();
            return new MatchStats(counted.Length, counted.Count(item => item.Seat!.Place == 1));
        }
        var latest = mine.Reverse().Take(recent).Select(item => new RecentMatch(item.Match.Game, item.FinishedAt, item.Match.HasBots,
            item.Seat!.Place, item.Match.Scores,
            item.Match.Seats.OrderBy(seat => seat.Place).ThenBy(seat => seat.Seat)
                .Select(seat => new RecentPlayer(seat.Name, seat.Team, seat.Place, seat.IsBot, seat.Seat == item.Seat.Seat)).ToArray()));
        return Task.FromResult(new StatsView(Totals(MatchRecord.Belote), Totals(MatchRecord.Poker), latest.ToArray()));
    }
}
