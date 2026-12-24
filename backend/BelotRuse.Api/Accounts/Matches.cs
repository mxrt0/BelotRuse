using System.Collections.Concurrent;
using System.Text.Json;
using System.Threading.Channels;
using Npgsql;

namespace BelotRuse.Api.Accounts;

/// <summary>One seat of a finished game. Place 1 wins; in Belote both winners share place 1.</summary>
public sealed record MatchSeat(int Seat, Guid? UserId, string Name, bool IsBot, int? Team, int Place)
{
    /// <summary>What the player did along the way, for achievements only; it isn't saved with the match.</summary>
    public IReadOnlyDictionary<Feat, int> Feats { get; init; } = new Dictionary<Feat, int>();

    /// <summary>The player left before the end: a loss, whatever the others did afterwards.</summary>
    public bool Left { get; init; }

    /// <summary>
    /// False when someone else's leaving spoiled this player's result (they stayed and lost), so it changes nothing for them.
    /// A game that had bots from the start is <see cref="MatchRecord.HasBots"/> instead.
    /// </summary>
    public bool Counted { get; init; } = true;
}

/// <summary>A finished Belote or Santase match or poker tournament, built inside the room lock.</summary>
public sealed record MatchRecord(string Game, bool HasBots, IReadOnlyList<MatchSeat> Seats, IReadOnlyList<int>? Scores = null)
{
    public const string Belote = "belote";
    public const string Poker = "poker";
    public const string Santase = "santase";

    /// <summary>Belote only: "ruse" or "classic", kept in the match summary.</summary>
    public string? RuleSet { get; init; }

    /// <summary>The weekly cup this game counts for, if it was seated by the cup queue.</summary>
    public Cups.CupWindow? Cup { get; init; }

    /// <summary>Only games with a signed-in player are worth saving.</summary>
    public bool HasAccounts => Seats.Any(seat => seat.UserId is not null);

    /// <summary>Whether this result goes into the player's win rate, rating and achievements.</summary>
    public bool CountsFor(MatchSeat seat) => !HasBots && seat.Counted;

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
    IReadOnlyList<int>? Scores, IReadOnlyList<RecentPlayer> Players)
{
    /// <summary>How much this match moved the player's Belote rating; null when it wasn't rated.</summary>
    public int? RatingChange { get; init; }
    /// <summary>The player left this game, so it is their loss.</summary>
    public bool Left { get; init; }
    /// <summary>False for games with bots and for results someone else's leaving spoiled.</summary>
    public bool Counted { get; init; } = true;
}
/// <summary>What GET /api/profile/stats returns. Games with bots appear in Recent but never count in the totals.</summary>
public sealed record StatsView(MatchStats Belote, MatchStats Poker, IReadOnlyList<RecentMatch> Recent)
{
    public MatchStats Santase { get; init; } = new(0, 0);
    /// <summary>Null until the player's first rated Belote match.</summary>
    public PlayerRating? BeloteRating { get; init; }
    /// <summary>Null until the player's first rated Santase match.</summary>
    public PlayerRating? SantaseRating { get; init; }
}

/// <summary>A ranked player as the store returns it; the endpoint turns UserId into IsYou before it leaves the server.</summary>
public sealed record LeaderboardPlayer(Guid UserId, string Name, string? Avatar, string? Color, long? PhotoVersion, int Played, int Wins,
    int? Rating = null)
{
    public Guid? PublicId { get; init; }
}
public sealed record LeaderboardEntry(int Rank, string Name, string? Avatar, string? Color, string? Photo, int Played, int Wins, bool IsYou)
{
    public int? Rating { get; init; }
    /// <summary>The address of their page (Players.cs). Given even for a hidden one, so a link never tells who hid it from whom.</summary>
    public Guid? PlayerId { get; init; }
}

public static class LeaderboardRules
{
    public const int MinimumGames = 5;
    public const int Size = 20;

    /// <summary>
    /// Belote and Santase: highest rating first. Poker: best win rate first. Then most wins, then most games.
    /// Equal records share a rank.
    /// </summary>
    public static IReadOnlyList<LeaderboardPlayer> Rank(IEnumerable<LeaderboardPlayer> players, bool byRating = false) => players
        .Where(player => player.Played >= MinimumGames)
        .OrderByDescending(player => byRating ? player.Rating ?? RatingRules.Start : 0)
        .ThenByDescending(player => (double)player.Wins / player.Played)
        .ThenByDescending(player => player.Wins)
        .ThenByDescending(player => player.Played)
        .ThenBy(player => player.Name, StringComparer.CurrentCulture)
        .Take(Size)
        .ToArray();

    public static IReadOnlyList<LeaderboardEntry> View(IReadOnlyList<LeaderboardPlayer> ranked, Guid? viewer)
    {
        var entries = new List<LeaderboardEntry>(ranked.Count);
        for (var index = 0; index < ranked.Count; index++)
        {
            var player = ranked[index];
            var previous = index > 0 ? ranked[index - 1] : null;
            var tied = previous is not null && previous.Wins == player.Wins && previous.Played == player.Played && previous.Rating == player.Rating;
            entries.Add(new LeaderboardEntry(tied ? entries[^1].Rank : index + 1, player.Name, player.Avatar, player.Color,
                player.PhotoVersion is { } version ? PhotoRules.Url(player.UserId, version) : null,
                player.Played, player.Wins, player.UserId == viewer) { Rating = player.Rating, PlayerId = player.PublicId });
        }
        return entries;
    }
}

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
public sealed class QueuedMatchRecorder(IMatchStore store, ILogger<QueuedMatchRecorder> logger, Cups.ICupStore? cups = null,
    IAchievementStore? achievements = null, IAchievementNotifier? notifier = null,
    IChallengeStore? challenges = null, ChallengeCalendar? calendar = null, TimeProvider? time = null)
    : BackgroundService, IMatchRecorder
{
    // The time is when the game finished: a slow database must not move it to the next day's challenge.
    private readonly Channel<(MatchRecord Match, DateTimeOffset At)> _queue = Channel.CreateBounded<(MatchRecord, DateTimeOffset)>(
        new BoundedChannelOptions(1000) { FullMode = BoundedChannelFullMode.DropOldest, SingleReader = true });

    public void Record(MatchRecord match)
    {
        if (match.HasAccounts) _queue.Writer.TryWrite((match, (time ?? TimeProvider.System).GetUtcNow()));
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var (match, at) in _queue.Reader.ReadAllAsync(stoppingToken))
        {
            await Attempt(() => store.Save(match, stoppingToken), $"save a finished {match.Game} game", stoppingToken);
            // Separate from saving the match, so a retry never saves the match twice.
            if (match.Cup is { } cup && cups is not null)
                await Attempt(() => cups.Record(cup, match, stoppingToken), $"add a game to cup {cup.Id}", stoppingToken);
            if (achievements is null) continue;
            IReadOnlyList<EarnedAchievement> earned = [];
            await Attempt(async () => earned = await achievements.Record(match, stoppingToken), $"count a {match.Game} game for achievements", stoppingToken);
            if (earned.Count > 0 && notifier is not null) await notifier.Tell(earned);
            if (challenges is not null && calendar is not null) await CountForChallenge(match, calendar.Day(at), stoppingToken);
        }
    }

    private async Task CountForChallenge(MatchRecord match, DateOnly day, CancellationToken stoppingToken)
    {
        IReadOnlyList<CompletedChallenge> completed = [];
        await Attempt(async () => completed = await challenges!.Record(match, day, stoppingToken), $"count a {match.Game} game for the daily challenge", stoppingToken);
        foreach (var player in completed)
        {
            if (notifier is not null) await notifier.Tell(player);
            IReadOnlyList<EarnedAchievement> earned = [];
            await Attempt(async () => earned = await achievements!.RecordStreak(player.UserId, player.Streak, stoppingToken), "award a challenge streak", stoppingToken);
            if (earned.Count > 0 && notifier is not null) await notifier.Tell(earned);
        }
    }

    // Three tries for a refused write, about five minutes for a database that can't be reached.
    private async Task Attempt(Func<Task> write, string what, CancellationToken stoppingToken)
    {
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                await write();
                return;
            }
            catch (Exception error) when (error is not OperationCanceledException)
            {
                if (attempt >= (error is NpgsqlException { IsTransient: true } or TimeoutException ? 12 : 3))
                {
                    logger.LogError(error, "Could not {What}.", what);
                    return;
                }
                await Task.Delay(TimeSpan.FromSeconds(5 * attempt), stoppingToken);
            }
        }
    }
}

public interface IMatchStore
{
    Task Save(MatchRecord match, CancellationToken cancellation);
    Task<StatsView> Stats(Guid userId, int recent, CancellationToken cancellation);

    /// <summary>Every signed-in player's totals in one game, counting only games without bots.</summary>
    Task<IReadOnlyList<LeaderboardPlayer>> Totals(string game, CancellationToken cancellation);

    /// <summary>Unlinks a deleted account from its games. Opponents keep their history, under the name only.</summary>
    Task Forget(Guid userId, CancellationToken cancellation);

    /// <summary>The player's rating in one game, or null before their first rated match.</summary>
    Task<PlayerRating?> Rating(Guid userId, string game, CancellationToken cancellation);
}

public sealed class PostgresMatchStore(NpgsqlDataSource database) : IMatchStore
{
    public async Task Forget(Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("update public.match_players set user_id = null where user_id = $1");
        command.Parameters.Add(new() { Value = userId });
        await command.ExecuteNonQueryAsync(cancellation);
    }

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public async Task Save(MatchRecord match, CancellationToken cancellation)
    {
        await using var connection = await database.OpenConnectionAsync(cancellation);
        await using var transaction = await connection.BeginTransactionAsync(cancellation);
        match = await WithoutDeletedAccounts(match, connection, transaction, cancellation);
        await using var insert = new NpgsqlCommand(
            "insert into public.matches (game, has_bots, summary) values ($1, $2, $3::jsonb) returning id", connection, transaction)
        {
            Parameters =
            {
                new() { Value = match.Game },
                new() { Value = match.HasBots },
                new() { Value = JsonSerializer.Serialize(new { scores = match.Scores, ruleSet = match.RuleSet }, Json) }
            }
        };
        var id = (long)(await insert.ExecuteScalarAsync(cancellation))!;

        var changes = await ApplyRatings(match, connection, transaction, cancellation);

        await using var batch = new NpgsqlBatch(connection, transaction);
        foreach (var seat in match.Seats)
            batch.BatchCommands.Add(new NpgsqlBatchCommand(
                "insert into public.match_players (match_id, seat, user_id, name, is_bot, team, place, rating_change, counted, left_early) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)")
            {
                Parameters =
                {
                    new() { Value = id },
                    new() { Value = (short)seat.Seat },
                    new() { Value = (object?)seat.UserId ?? DBNull.Value },
                    new() { Value = seat.Name },
                    new() { Value = seat.IsBot },
                    new() { Value = seat.Team is { } team ? (short)team : DBNull.Value },
                    new() { Value = (short)seat.Place },
                    new() { Value = seat.UserId is { } user && changes.TryGetValue(user, out var change) ? (short)change : DBNull.Value },
                    new() { Value = match.CountsFor(seat) },
                    new() { Value = seat.Left }
                }
            });
        await batch.ExecuteNonQueryAsync(cancellation);
        await transaction.CommitAsync(cancellation);
    }

    // Someone may have deleted their account during the game; the others keep their result.
    private static async Task<MatchRecord> WithoutDeletedAccounts(MatchRecord match, NpgsqlConnection connection,
        NpgsqlTransaction transaction, CancellationToken cancellation)
    {
        var known = new HashSet<Guid>();
        await using var select = new NpgsqlCommand("select id from auth.users where id = any($1)", connection, transaction)
            { Parameters = { new() { Value = match.Seats.Where(seat => seat.UserId is not null).Select(seat => seat.UserId!.Value).ToArray() } } };
        await using var reader = await select.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation)) known.Add(reader.GetGuid(0));
        return match with { Seats = match.Seats.Select(seat => seat.UserId is { } id && !known.Contains(id) ? seat with { UserId = null } : seat).ToArray() };
    }

    // Matches are saved one at a time (QueuedMatchRecorder), and the rows are locked anyway.
    private static async Task<IReadOnlyDictionary<Guid, int>> ApplyRatings(MatchRecord match, NpgsqlConnection connection,
        NpgsqlTransaction transaction, CancellationToken cancellation)
    {
        if (!RatingRules.Counts(match)) return new Dictionary<Guid, int>();
        var users = match.Seats.Where(seat => seat.UserId is not null).Select(seat => seat.UserId!.Value).ToArray();
        var current = new Dictionary<Guid, PlayerRating>();
        await using (var select = new NpgsqlCommand(
            "select user_id, rating, peak, games from public.ratings where game = $1 and user_id = any($2) for update", connection, transaction)
            { Parameters = { new() { Value = match.Game }, new() { Value = users } } })
        await using (var reader = await select.ExecuteReaderAsync(cancellation))
            while (await reader.ReadAsync(cancellation))
                current[reader.GetGuid(0)] = new PlayerRating(reader.GetInt32(1), reader.GetInt32(2), reader.GetInt32(3));

        var changes = RatingRules.Changes(match, current);
        await using var batch = new NpgsqlBatch(connection, transaction);
        foreach (var (user, change) in changes)
        {
            var after = RatingRules.Apply(current.GetValueOrDefault(user), change);
            batch.BatchCommands.Add(new NpgsqlBatchCommand("""
                insert into public.ratings (user_id, game, rating, peak, games, updated_at) values ($1, $2, $3, $4, $5, now())
                on conflict (user_id, game) do update set rating = excluded.rating, peak = excluded.peak, games = excluded.games, updated_at = now()
                """)
            {
                Parameters =
                {
                    new() { Value = user }, new() { Value = match.Game }, new() { Value = after.Rating },
                    new() { Value = after.Peak }, new() { Value = after.Games }
                }
            });
        }
        if (batch.BatchCommands.Count > 0) await batch.ExecuteNonQueryAsync(cancellation);
        return changes;
    }

    public async Task<PlayerRating?> Rating(Guid userId, string game, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("select rating, peak, games from public.ratings where user_id = $1 and game = $2");
        command.Parameters.Add(new() { Value = userId });
        command.Parameters.Add(new() { Value = game });
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        return await reader.ReadAsync(cancellation) ? new PlayerRating(reader.GetInt32(0), reader.GetInt32(1), reader.GetInt32(2)) : null;
    }

    public async Task<StatsView> Stats(Guid userId, int recent, CancellationToken cancellation)
    {
        await using var batch = database.CreateBatch();
        batch.BatchCommands.Add(new NpgsqlBatchCommand("""
            select m.game, count(*), count(*) filter (where p.place = 1)
            from public.match_players p join public.matches m on m.id = p.match_id
            where p.user_id = $1 and p.counted
            group by m.game
            """) { Parameters = { new() { Value = userId } } });
        batch.BatchCommands.Add(new NpgsqlBatchCommand("""
            select m.game, m.finished_at, m.has_bots, p.place, m.summary::text, p.rating_change, p.left_early, p.counted,
                (select json_agg(json_build_object('name', o.name, 'team', o.team, 'place', o.place, 'isBot', o.is_bot,
                        'isYou', o.seat = p.seat) order by o.place, o.seat)
                 from public.match_players o where o.match_id = m.id)::text
            from public.match_players p join public.matches m on m.id = p.match_id
            where p.user_id = $1
            order by m.finished_at desc
            limit $2
            """) { Parameters = { new() { Value = userId }, new() { Value = recent } } });
        batch.BatchCommands.Add(new NpgsqlBatchCommand(
            "select game, rating, peak, games from public.ratings where user_id = $1")
            { Parameters = { new() { Value = userId } } });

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
                JsonSerializer.Deserialize<RecentPlayer[]>(reader.GetString(8), Json) ?? [])
            { RatingChange = reader.IsDBNull(5) ? null : reader.GetInt16(5), Left = reader.GetBoolean(6), Counted = reader.GetBoolean(7) });
        }

        await reader.NextResultAsync(cancellation);
        var ratings = new Dictionary<string, PlayerRating>();
        while (await reader.ReadAsync(cancellation))
            ratings[reader.GetString(0)] = new PlayerRating(reader.GetInt32(1), reader.GetInt32(2), reader.GetInt32(3));

        return new StatsView(totals.GetValueOrDefault(MatchRecord.Belote, new(0, 0)),
            totals.GetValueOrDefault(MatchRecord.Poker, new(0, 0)), matches)
        {
            Santase = totals.GetValueOrDefault(MatchRecord.Santase, new(0, 0)),
            BeloteRating = ratings.GetValueOrDefault(MatchRecord.Belote),
            SantaseRating = ratings.GetValueOrDefault(MatchRecord.Santase)
        };
    }

    public async Task<IReadOnlyList<LeaderboardPlayer>> Totals(string game, CancellationToken cancellation)
    {
        // Players choose their name in the profile; before that, the name they last played under.
        await using var command = database.CreateCommand($"""
            select p.user_id,
                coalesce(nullif(pr.display_name, ''), (array_agg(p.name order by m.finished_at desc))[1]),
                pr.settings ->> 'avatar', pr.settings ->> 'color',
                (select (extract(epoch from a.updated_at) * 1000)::bigint from public.avatars a where a.user_id = p.user_id),
                count(*), count(*) filter (where p.place = 1), r.rating
            from public.match_players p
                join public.matches m on m.id = p.match_id
                left join public.profiles pr on pr.user_id = p.user_id
                left join public.ratings r on r.user_id = p.user_id and r.game = m.game
            where p.user_id is not null and p.counted and m.game = $1
            group by p.user_id, pr.display_name, pr.settings, r.rating
            having count(*) >= {LeaderboardRules.MinimumGames}
            """);
        command.Parameters.Add(new() { Value = game });
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        var players = new List<LeaderboardPlayer>();
        while (await reader.ReadAsync(cancellation))
            players.Add(new LeaderboardPlayer(reader.GetGuid(0), reader.GetString(1),
                reader.IsDBNull(2) ? null : reader.GetString(2), reader.IsDBNull(3) ? null : reader.GetString(3),
                reader.IsDBNull(4) ? null : reader.GetInt64(4), (int)reader.GetInt64(5), (int)reader.GetInt64(6),
                reader.IsDBNull(7) ? null : reader.GetInt32(7)));
        return players;
    }

    private sealed record Summary(int[]? Scores);
}

/// <summary>Keeps finished games in memory. Used by tests.</summary>
public sealed class InMemoryMatchStore : IMatchStore
{
    private readonly ConcurrentQueue<(MatchRecord Match, DateTimeOffset FinishedAt, IReadOnlyDictionary<Guid, int> Changes)> _matches = new();
    private readonly ConcurrentDictionary<(Guid, string), PlayerRating> _ratings = new();

    public Task<PlayerRating?> Rating(Guid userId, string game, CancellationToken cancellation) =>
        Task.FromResult(_ratings.TryGetValue((userId, game), out var rating) ? rating : null);

    public IReadOnlyList<MatchRecord> Saved => _matches.Select(item => item.Match).ToArray();

    public Task Forget(Guid userId, CancellationToken cancellation)
    {
        var kept = _matches.ToArray();
        _matches.Clear();
        foreach (var (match, finishedAt, changes) in kept)
            _matches.Enqueue((match with { Seats = match.Seats.Select(seat => seat.UserId == userId ? seat with { UserId = null } : seat).ToArray() },
                finishedAt, changes));
        foreach (var key in _ratings.Keys.Where(key => key.Item1 == userId)) _ratings.TryRemove(key, out _);
        return Task.CompletedTask;
    }

    public Task Save(MatchRecord match, CancellationToken cancellation)
    {
        var current = match.Seats.Where(seat => seat.UserId is not null)
            .Select(seat => (Id: seat.UserId!.Value, Rating: _ratings.GetValueOrDefault((seat.UserId!.Value, match.Game))))
            .Where(item => item.Rating is not null)
            .ToDictionary(item => item.Id, item => item.Rating!);
        var changes = RatingRules.Changes(match, current);
        foreach (var (user, change) in changes)
            _ratings[(user, match.Game)] = RatingRules.Apply(current.GetValueOrDefault(user), change);
        _matches.Enqueue((match, DateTimeOffset.UtcNow, changes));
        return Task.CompletedTask;
    }

    public Task<StatsView> Stats(Guid userId, int recent, CancellationToken cancellation)
    {
        var mine = _matches
            .Select(item => (item.Match, item.FinishedAt, item.Changes, Seat: item.Match.Seats.FirstOrDefault(seat => seat.UserId == userId)))
            .Where(item => item.Seat is not null)
            .ToArray();
        MatchStats Totals(string game)
        {
            var counted = mine.Where(item => item.Match.Game == game && item.Match.CountsFor(item.Seat!)).ToArray();
            return new MatchStats(counted.Length, counted.Count(item => item.Seat!.Place == 1));
        }
        var latest = mine.Reverse().Take(recent).Select(item => new RecentMatch(item.Match.Game, item.FinishedAt, item.Match.HasBots,
            item.Seat!.Place, item.Match.Scores,
            item.Match.Seats.OrderBy(seat => seat.Place).ThenBy(seat => seat.Seat)
                .Select(seat => new RecentPlayer(seat.Name, seat.Team, seat.Place, seat.IsBot, seat.Seat == item.Seat.Seat)).ToArray())
            { RatingChange = item.Changes.TryGetValue(userId, out var change) ? change : null,
                Left = item.Seat.Left, Counted = item.Match.CountsFor(item.Seat) });
        return Task.FromResult(new StatsView(Totals(MatchRecord.Belote), Totals(MatchRecord.Poker), latest.ToArray())
        {
            Santase = Totals(MatchRecord.Santase),
            BeloteRating = _ratings.GetValueOrDefault((userId, MatchRecord.Belote)),
            SantaseRating = _ratings.GetValueOrDefault((userId, MatchRecord.Santase))
        });
    }

    public Task<IReadOnlyList<LeaderboardPlayer>> Totals(string game, CancellationToken cancellation)
    {
        var seats = _matches.Where(item => item.Match.Game == game)
            .SelectMany(item => item.Match.Seats.Where(seat => seat.UserId is not null && item.Match.CountsFor(seat)));
        IReadOnlyList<LeaderboardPlayer> players = seats.GroupBy(seat => seat.UserId!.Value)
            .Select(group => new LeaderboardPlayer(group.Key, group.Last().Name, null, null, null, group.Count(), group.Count(seat => seat.Place == 1),
                _ratings.GetValueOrDefault((group.Key, game))?.Rating))
            .ToArray();
        return Task.FromResult(players);
    }
}

/// <summary>Keeps each game's ranking for a minute, so a busy page never hammers the database.</summary>
public sealed class Leaderboard(IMatchStore store, TimeProvider time, IProfileStore? profiles = null)
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(1);
    private readonly ConcurrentDictionary<string, (DateTimeOffset At, Task<IReadOnlyList<LeaderboardPlayer>> Ranking)> _cache = new();

    public async Task<IReadOnlyList<LeaderboardEntry>> Get(string game, Guid? viewer, CancellationToken cancellation)
    {
        var now = time.GetUtcNow();
        var cached = _cache.AddOrUpdate(game, _ => (now, Load(game)),
            (_, old) => now - old.At < Lifetime && !old.Ranking.IsFaulted ? old : (now, Load(game)));
        return LeaderboardRules.View(await cached.Ranking.WaitAsync(cancellation), viewer);
    }

    private async Task<IReadOnlyList<LeaderboardPlayer>> Load(string game)
    {
        var ranked = LeaderboardRules.Rank(await store.Totals(game, CancellationToken.None), byRating: game != MatchRecord.Poker);
        if (profiles is null) return ranked;
        var pages = await profiles.PublicIds([.. ranked.Select(player => player.UserId)], CancellationToken.None);
        return [.. ranked.Select(player => player with { PublicId = pages.TryGetValue(player.UserId, out var page) ? page : null })];
    }
}
