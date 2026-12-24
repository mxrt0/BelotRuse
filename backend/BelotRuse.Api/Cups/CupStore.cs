using BelotRuse.Api.Accounts;
using Npgsql;

namespace BelotRuse.Api.Cups;

/// <summary>One row of a cup's standings. The user id never leaves the server.</summary>
public sealed record CupStanding(int Place, Guid UserId, string Name, string? Avatar, string? Color, string? Photo,
    int Points, int Games, int Wins)
{
    public Guid? PublicId { get; init; }
}

/// <summary>A trophy: a top-three place in a finished cup.</summary>
public sealed record CupAward(string CupId, string Game, int Place, DateTimeOffset StartsAt, int PrizeDays);

/// <summary>A player's score in one cup, for their data export.</summary>
public sealed record CupResult(string CupId, int Points, int Games, int Wins);

public interface ICupStore
{
    /// <summary>Adds one finished cup game to its players' scores. Ignored once the cup is final.</summary>
    Task Record(CupWindow cup, MatchRecord match, CancellationToken cancellation);
    Task<IReadOnlyList<CupStanding>> Standings(string cupId, int top, CancellationToken cancellation);
    Task<CupStanding?> Standing(string cupId, Guid userId, CancellationToken cancellation);
    /// <summary>Gives the top three their trophies once. Returns false when the cup was already final.</summary>
    Task<bool> Finalize(CupWindow cup, CancellationToken cancellation);
    Task<IReadOnlyList<CupAward>> Awards(Guid userId, CancellationToken cancellation);
    /// <summary>A final cup's top three.</summary>
    Task<IReadOnlyList<(Guid UserId, int Place)>> Winners(string cupId, CancellationToken cancellation);
    Task<IReadOnlyList<CupResult>> Results(Guid userId, CancellationToken cancellation);
}

public sealed class PostgresCupStore(NpgsqlDataSource database) : ICupStore
{
    // Points, then wins, then fewer games, then whoever got there first.
    private const string Order = "e.points desc, e.wins desc, e.games, e.last_game_at, e.user_id";

    private const string Person = """
        coalesce(nullif(pr.display_name, ''),
            (select mp.name from public.match_players mp where mp.user_id = e.user_id order by mp.match_id desc limit 1), 'Играч'),
        pr.settings ->> 'avatar', pr.settings ->> 'color',
        (select (extract(epoch from a.updated_at) * 1000)::bigint from public.avatars a where a.user_id = e.user_id)
        """;

    public async Task Record(CupWindow cup, MatchRecord match, CancellationToken cancellation)
    {
        await using var connection = await database.OpenConnectionAsync(cancellation);
        await using var transaction = await connection.BeginTransactionAsync(cancellation);
        await using (var create = new NpgsqlCommand(
            "insert into public.cups (id, game, starts_at, ends_at) values ($1, $2, $3, $4) on conflict do nothing", connection, transaction)
            { Parameters = { new() { Value = cup.Id }, new() { Value = cup.Game }, new() { Value = cup.StartsAt }, new() { Value = cup.EndsAt } } })
            await create.ExecuteNonQueryAsync(cancellation);
        await using (var final = new NpgsqlCommand("select finalized_at is not null from public.cups where id = $1 for update", connection, transaction)
            { Parameters = { new() { Value = cup.Id } } })
            if (await final.ExecuteScalarAsync(cancellation) is true) return;

        await using var batch = new NpgsqlBatch(connection, transaction);
        foreach (var seat in match.Seats.Where(seat => seat.UserId is not null && seat.Counted))
        {
            var won = seat.Place == 1;
            batch.BatchCommands.Add(new NpgsqlBatchCommand("""
                insert into public.cup_entries as e (cup_id, user_id, points, games, wins, streak, last_game_at)
                select $1, $2, $3, 1, $4, $4, now() where exists (select 1 from auth.users u where u.id = $2)
                on conflict (cup_id, user_id) do update set
                    points = e.points + case when $5 then case when e.streak > 0 then $6 else $3 end else 0 end,
                    games = e.games + 1,
                    wins = e.wins + $4,
                    streak = case when $5 then e.streak + 1 else 0 end,
                    last_game_at = now()
                """)
            {
                Parameters =
                {
                    new() { Value = cup.Id },
                    new() { Value = seat.UserId!.Value },
                    new() { Value = won ? CupScoring.Win : 0 },
                    new() { Value = won ? 1 : 0 },
                    new() { Value = won },
                    new() { Value = CupScoring.StreakWin }
                }
            });
        }
        if (batch.BatchCommands.Count > 0) await batch.ExecuteNonQueryAsync(cancellation);
        await transaction.CommitAsync(cancellation);
    }

    public async Task<IReadOnlyList<CupStanding>> Standings(string cupId, int top, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand($"""
            select e.user_id, {Person}, e.points, e.games, e.wins
            from public.cup_entries e left join public.profiles pr on pr.user_id = e.user_id
            where e.cup_id = $1 order by {Order} limit $2
            """);
        command.Parameters.Add(new() { Value = cupId });
        command.Parameters.Add(new() { Value = top });
        var rows = new List<CupStanding>();
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation)) rows.Add(Read(reader, rows.Count + 1));
        return rows;
    }

    public async Task<CupStanding?> Standing(string cupId, Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand($"""
            select * from (
                select e.user_id, {Person}, e.points, e.games, e.wins, row_number() over (order by {Order}) as place
                from public.cup_entries e left join public.profiles pr on pr.user_id = e.user_id
                where e.cup_id = $1) ranked
            where user_id = $2
            """);
        command.Parameters.Add(new() { Value = cupId });
        command.Parameters.Add(new() { Value = userId });
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        return await reader.ReadAsync(cancellation) ? Read(reader, (int)reader.GetInt64(8)) : null;
    }

    public async Task<bool> Finalize(CupWindow cup, CancellationToken cancellation)
    {
        await using var connection = await database.OpenConnectionAsync(cancellation);
        await using var transaction = await connection.BeginTransactionAsync(cancellation);
        await using (var create = new NpgsqlCommand(
            "insert into public.cups (id, game, starts_at, ends_at) values ($1, $2, $3, $4) on conflict do nothing", connection, transaction)
            { Parameters = { new() { Value = cup.Id }, new() { Value = cup.Game }, new() { Value = cup.StartsAt }, new() { Value = cup.EndsAt } } })
            await create.ExecuteNonQueryAsync(cancellation);
        await using (var final = new NpgsqlCommand(
            "update public.cups set finalized_at = now() where id = $1 and finalized_at is null", connection, transaction)
            { Parameters = { new() { Value = cup.Id } } })
            if (await final.ExecuteNonQueryAsync(cancellation) == 0) return false;

        await using (var award = new NpgsqlCommand($"""
            insert into public.cup_awards (cup_id, user_id, place, prize_days)
            select $1, user_id, place, case place when 1 then $2 else $3 end from (
                select e.user_id, row_number() over (order by {Order}) as place
                from public.cup_entries e where e.cup_id = $1 and e.points > 0) ranked
            where place <= 3
            """, connection, transaction)
            { Parameters = { new() { Value = cup.Id }, new() { Value = (short)CupScoring.PrizeDays(1) }, new() { Value = (short)CupScoring.PrizeDays(2) } } })
            await award.ExecuteNonQueryAsync(cancellation);
        await transaction.CommitAsync(cancellation);
        return true;
    }

    public async Task<IReadOnlyList<CupAward>> Awards(Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("""
            select a.cup_id, c.game, a.place, c.starts_at, a.prize_days
            from public.cup_awards a join public.cups c on c.id = a.cup_id
            where a.user_id = $1 order by c.starts_at desc limit 50
            """);
        command.Parameters.Add(new() { Value = userId });
        var awards = new List<CupAward>();
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation))
            awards.Add(new CupAward(reader.GetString(0), reader.GetString(1), reader.GetInt16(2),
                reader.GetFieldValue<DateTimeOffset>(3), reader.GetInt16(4)));
        return awards;
    }

    public async Task<IReadOnlyList<(Guid UserId, int Place)>> Winners(string cupId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("select user_id, place from public.cup_awards where cup_id = $1 order by place");
        command.Parameters.Add(new() { Value = cupId });
        var winners = new List<(Guid, int)>();
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation)) winners.Add((reader.GetGuid(0), reader.GetInt16(1)));
        return winners;
    }

    public async Task<IReadOnlyList<CupResult>> Results(Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand(
            "select cup_id, points, games, wins from public.cup_entries where user_id = $1 order by last_game_at desc");
        command.Parameters.Add(new() { Value = userId });
        var results = new List<CupResult>();
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation))
            results.Add(new CupResult(reader.GetString(0), reader.GetInt32(1), reader.GetInt32(2), reader.GetInt32(3)));
        return results;
    }

    private static CupStanding Read(NpgsqlDataReader reader, int place)
    {
        var id = reader.GetGuid(0);
        return new CupStanding(place, id, reader.GetString(1),
            reader.IsDBNull(2) ? null : reader.GetString(2), reader.IsDBNull(3) ? null : reader.GetString(3),
            reader.IsDBNull(4) ? null : PhotoRules.Url(id, reader.GetInt64(4)),
            reader.GetInt32(5), reader.GetInt32(6), reader.GetInt32(7));
    }
}

/// <summary>Keeps cups in memory, for tests. Names are whatever the player sat down with.</summary>
public sealed class InMemoryCupStore : ICupStore
{
    private sealed class Entry
    {
        public required Guid UserId;
        public required string Name;
        public int Points, Games, Wins, Streak;
        public long Order;
    }

    private readonly Lock _lock = new();
    private readonly Dictionary<string, CupWindow> _cups = [];
    private readonly HashSet<string> _final = [];
    private readonly Dictionary<string, Dictionary<Guid, Entry>> _entries = [];
    private readonly List<(CupAward Award, Guid UserId)> _awards = [];
    private long _sequence;

    public Task Record(CupWindow cup, MatchRecord match, CancellationToken cancellation)
    {
        lock (_lock)
        {
            _cups.TryAdd(cup.Id, cup);
            if (_final.Contains(cup.Id)) return Task.CompletedTask;
            var entries = _entries.TryGetValue(cup.Id, out var found) ? found : _entries[cup.Id] = [];
            foreach (var seat in match.Seats.Where(seat => seat.UserId is not null && seat.Counted))
            {
                if (!entries.TryGetValue(seat.UserId!.Value, out var entry))
                    entries[seat.UserId.Value] = entry = new Entry { UserId = seat.UserId.Value, Name = seat.Name };
                var won = seat.Place == 1;
                var (points, streak) = CupScoring.After(won, entry.Streak);
                entry.Points += points;
                entry.Games++;
                entry.Wins += won ? 1 : 0;
                entry.Streak = streak;
                entry.Order = ++_sequence;
            }
            return Task.CompletedTask;
        }
    }

    public Task<IReadOnlyList<CupStanding>> Standings(string cupId, int top, CancellationToken cancellation)
    {
        lock (_lock) return Task.FromResult<IReadOnlyList<CupStanding>>(Ranked(cupId).Take(top).ToArray());
    }

    public Task<CupStanding?> Standing(string cupId, Guid userId, CancellationToken cancellation)
    {
        lock (_lock) return Task.FromResult(Ranked(cupId).FirstOrDefault(row => row.UserId == userId));
    }

    public Task<bool> Finalize(CupWindow cup, CancellationToken cancellation)
    {
        lock (_lock)
        {
            _cups.TryAdd(cup.Id, cup);
            if (!_final.Add(cup.Id)) return Task.FromResult(false);
            foreach (var row in Ranked(cup.Id).Where(row => row.Points > 0).Take(3))
                _awards.Add((new CupAward(cup.Id, cup.Game, row.Place, cup.StartsAt, CupScoring.PrizeDays(row.Place)), row.UserId));
            return Task.FromResult(true);
        }
    }

    public Task<IReadOnlyList<CupAward>> Awards(Guid userId, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult<IReadOnlyList<CupAward>>(_awards.Where(award => award.UserId == userId)
                .Select(award => award.Award).OrderByDescending(award => award.StartsAt).ToArray());
    }

    public Task<IReadOnlyList<(Guid UserId, int Place)>> Winners(string cupId, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult<IReadOnlyList<(Guid, int)>>(_awards.Where(award => award.Award.CupId == cupId)
                .Select(award => (award.UserId, award.Award.Place)).ToArray());
    }

    public Task<IReadOnlyList<CupResult>> Results(Guid userId, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult<IReadOnlyList<CupResult>>(_entries
                .SelectMany(cup => cup.Value.Values.Where(entry => entry.UserId == userId)
                    .Select(entry => new CupResult(cup.Key, entry.Points, entry.Games, entry.Wins)))
                .ToArray());
    }

    private IEnumerable<CupStanding> Ranked(string cupId) =>
        (_entries.TryGetValue(cupId, out var entries) ? entries.Values.AsEnumerable() : [])
            .OrderByDescending(entry => entry.Points).ThenByDescending(entry => entry.Wins)
            .ThenBy(entry => entry.Games).ThenBy(entry => entry.Order)
            .Select((entry, index) => new CupStanding(index + 1, entry.UserId, entry.Name, null, null, null, entry.Points, entry.Games, entry.Wins));
}
