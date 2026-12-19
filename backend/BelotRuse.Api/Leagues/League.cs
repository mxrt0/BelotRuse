using System.Globalization;
using BelotRuse.Api.Accounts;
using BelotRuse.Api.Cups;
using BelotRuse.Api.Rooms;
using Npgsql;

namespace BelotRuse.Api.Leagues;

/// <summary>A private league: a group of friends with a monthly table for one game. Its owner needs premium.</summary>
public sealed record League(Guid Id, string Code, string Name, string Game, Guid OwnerId, DateTimeOffset CreatedAt);

public sealed record LeagueMember(Guid UserId, string Name, string? Avatar, string? Color, string? Photo, DateTimeOffset JoinedAt);

public enum JoinResult { Joined, AlreadyMember, Full, TooMany }

public static class LeagueRules
{
    public const int MaxMembers = 30;
    public const int MaxOwned = 3;
    public const int MaxJoined = 10;
    public const int MinNameLength = 2;
    // A league game needs this many members at the table, so nobody scores alone against bots.
    public const int MinPeople = 2;
    public static readonly IReadOnlySet<string> Games = new HashSet<string>(StringComparer.Ordinal) { "belote", "santase" };

    /// <summary>A cleaned league name. Throws <see cref="ArgumentException"/> for a short, long or offensive one.</summary>
    public static string Name(string? name)
    {
        var cleaned = RoomNames.Normalize(name) ?? "";
        if (cleaned.Length < MinNameLength) throw new ArgumentException("Името на лигата е твърде кратко.");
        return cleaned;
    }

    public static string? Code(string? code) => FriendRules.Normalize(code);
}

/// <summary>
/// A season is a calendar month in Sofia time. It is stored like a cup (same tables and scoring), under an id
/// such as "league-ABCDEFGH-2027-01", so standings, streaks and the recorder queue all come for free.
/// </summary>
public sealed class LeagueSeasons(string timeZone = "Europe/Sofia")
{
    public const string Prefix = "league-";
    private readonly TimeZoneInfo _zone = TimeZoneInfo.FindSystemTimeZoneById(timeZone);

    public CupWindow Current(League league, DateTimeOffset now) => For(league, Month(now));

    public CupWindow Previous(League league, DateTimeOffset now) => For(league, Month(now).AddMonths(-1));

    /// <summary>The league code in a season id, or null for a weekly cup.</summary>
    public static string? CodeOf(string? cupId) =>
        cupId is not null && cupId.StartsWith(Prefix, StringComparison.Ordinal) && cupId.Length > Prefix.Length + FriendRules.CodeLength
            ? cupId.Substring(Prefix.Length, FriendRules.CodeLength) : null;

    private DateOnly Month(DateTimeOffset now)
    {
        var local = TimeZoneInfo.ConvertTime(now, _zone);
        return new DateOnly(local.Year, local.Month, 1);
    }

    private CupWindow For(League league, DateOnly month)
    {
        var start = Start(month);
        var end = Start(month.AddMonths(1));
        return new CupWindow($"{Prefix}{league.Code}-{month.ToString("yyyy-MM", CultureInfo.InvariantCulture)}", league.Game, start, end)
            { MinPeople = LeagueRules.MinPeople };
    }

    private DateTimeOffset Start(DateOnly day)
    {
        var local = day.ToDateTime(TimeOnly.MinValue);
        return new DateTimeOffset(local, _zone.GetUtcOffset(local));
    }
}

public interface ILeagueStore
{
    /// <summary>Creates a league with its owner as the first member; retries a clashing code.</summary>
    Task<League> Create(Guid ownerId, string name, string game, CancellationToken cancellation);
    Task<League?> Find(string code, CancellationToken cancellation);
    /// <summary>The leagues a player is in, owned ones included, newest first.</summary>
    Task<IReadOnlyList<League>> ForUser(Guid userId, CancellationToken cancellation);
    Task<IReadOnlyList<LeagueMember>> Members(Guid leagueId, CancellationToken cancellation);
    Task<bool> IsMember(Guid leagueId, Guid userId, CancellationToken cancellation);
    Task<JoinResult> Join(League league, Guid userId, CancellationToken cancellation);
    Task<bool> Remove(Guid leagueId, Guid userId, CancellationToken cancellation);
    /// <summary>Deletes the league, its members and every season's standings.</summary>
    Task Delete(League league, CancellationToken cancellation);
}

public sealed class PostgresLeagueStore(NpgsqlDataSource database) : ILeagueStore
{
    private const string Columns = "l.id, l.code, l.name, l.game, l.owner_id, l.created_at";

    public async Task<League> Create(Guid ownerId, string name, string game, CancellationToken cancellation)
    {
        for (var attempt = 0; ; attempt++)
        {
            var code = FriendRules.NewCode();
            await using var connection = await database.OpenConnectionAsync(cancellation);
            await using var transaction = await connection.BeginTransactionAsync(cancellation);
            try
            {
                await using var insert = new NpgsqlCommand("""
                    insert into public.leagues (code, name, game, owner_id) values ($1, $2, $3, $4) returning id, created_at
                    """, connection, transaction)
                    { Parameters = { new() { Value = code }, new() { Value = name }, new() { Value = game }, new() { Value = ownerId } } };
                Guid id;
                DateTimeOffset created;
                await using (var reader = await insert.ExecuteReaderAsync(cancellation))
                {
                    await reader.ReadAsync(cancellation);
                    id = reader.GetGuid(0);
                    created = reader.GetFieldValue<DateTimeOffset>(1);
                }
                await using (var member = new NpgsqlCommand("insert into public.league_members (league_id, user_id) values ($1, $2)", connection, transaction)
                    { Parameters = { new() { Value = id }, new() { Value = ownerId } } })
                    await member.ExecuteNonQueryAsync(cancellation);
                await transaction.CommitAsync(cancellation);
                return new League(id, code, name, game, ownerId, created);
            }
            catch (PostgresException error) when (error.SqlState == PostgresErrorCodes.UniqueViolation && attempt < 5)
            {
                // Another league has this code; try a new one.
            }
        }
    }

    public async Task<League?> Find(string code, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand($"select {Columns} from public.leagues l where l.code = $1");
        command.Parameters.Add(new() { Value = code });
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        return await reader.ReadAsync(cancellation) ? Read(reader) : null;
    }

    public async Task<IReadOnlyList<League>> ForUser(Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand($"""
            select {Columns} from public.leagues l join public.league_members m on m.league_id = l.id
            where m.user_id = $1 order by l.created_at desc
            """);
        command.Parameters.Add(new() { Value = userId });
        var leagues = new List<League>();
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation)) leagues.Add(Read(reader));
        return leagues;
    }

    public async Task<IReadOnlyList<LeagueMember>> Members(Guid leagueId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("""
            select m.user_id,
                coalesce(nullif(pr.display_name, ''),
                    (select mp.name from public.match_players mp where mp.user_id = m.user_id order by mp.match_id desc limit 1), 'Играч'),
                pr.settings ->> 'avatar', pr.settings ->> 'color',
                (select (extract(epoch from a.updated_at) * 1000)::bigint from public.avatars a where a.user_id = m.user_id),
                m.joined_at
            from public.league_members m left join public.profiles pr on pr.user_id = m.user_id
            where m.league_id = $1 order by m.joined_at
            """);
        command.Parameters.Add(new() { Value = leagueId });
        var members = new List<LeagueMember>();
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation))
        {
            var id = reader.GetGuid(0);
            members.Add(new LeagueMember(id, reader.GetString(1), reader.IsDBNull(2) ? null : reader.GetString(2),
                reader.IsDBNull(3) ? null : reader.GetString(3), reader.IsDBNull(4) ? null : PhotoRules.Url(id, reader.GetInt64(4)),
                reader.GetFieldValue<DateTimeOffset>(5)));
        }
        return members;
    }

    public async Task<bool> IsMember(Guid leagueId, Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("select exists (select 1 from public.league_members where league_id = $1 and user_id = $2)");
        command.Parameters.Add(new() { Value = leagueId });
        command.Parameters.Add(new() { Value = userId });
        return await command.ExecuteScalarAsync(cancellation) is true;
    }

    public async Task<JoinResult> Join(League league, Guid userId, CancellationToken cancellation)
    {
        await using var connection = await database.OpenConnectionAsync(cancellation);
        await using var transaction = await connection.BeginTransactionAsync(cancellation);
        // Locking the league row keeps two joins from both taking the last place.
        await using (var lockRow = new NpgsqlCommand("select 1 from public.leagues where id = $1 for update", connection, transaction)
            { Parameters = { new() { Value = league.Id } } })
            await lockRow.ExecuteNonQueryAsync(cancellation);
        await using var counts = new NpgsqlCommand("""
            select exists (select 1 from public.league_members where league_id = $1 and user_id = $2),
                (select count(*) from public.league_members where league_id = $1),
                (select count(*) from public.league_members where user_id = $2)
            """, connection, transaction) { Parameters = { new() { Value = league.Id }, new() { Value = userId } } };
        bool already;
        long members, joined;
        await using (var reader = await counts.ExecuteReaderAsync(cancellation))
        {
            await reader.ReadAsync(cancellation);
            (already, members, joined) = (reader.GetBoolean(0), reader.GetInt64(1), reader.GetInt64(2));
        }
        var result = already ? JoinResult.AlreadyMember
            : members >= LeagueRules.MaxMembers ? JoinResult.Full
            : joined >= LeagueRules.MaxJoined ? JoinResult.TooMany
            : JoinResult.Joined;
        if (result == JoinResult.Joined)
            await using (var insert = new NpgsqlCommand("insert into public.league_members (league_id, user_id) values ($1, $2)", connection, transaction)
                { Parameters = { new() { Value = league.Id }, new() { Value = userId } } })
                await insert.ExecuteNonQueryAsync(cancellation);
        await transaction.CommitAsync(cancellation);
        return result;
    }

    public async Task<bool> Remove(Guid leagueId, Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("delete from public.league_members where league_id = $1 and user_id = $2");
        command.Parameters.Add(new() { Value = leagueId });
        command.Parameters.Add(new() { Value = userId });
        return await command.ExecuteNonQueryAsync(cancellation) > 0;
    }

    public async Task Delete(League league, CancellationToken cancellation)
    {
        await using var connection = await database.OpenConnectionAsync(cancellation);
        await using var transaction = await connection.BeginTransactionAsync(cancellation);
        // Codes use only letters and digits, so they are safe inside a LIKE pattern.
        await using (var seasons = new NpgsqlCommand("delete from public.cups where id like $1", connection, transaction)
            { Parameters = { new() { Value = $"{LeagueSeasons.Prefix}{league.Code}-%" } } })
            await seasons.ExecuteNonQueryAsync(cancellation);
        await using (var delete = new NpgsqlCommand("delete from public.leagues where id = $1", connection, transaction)
            { Parameters = { new() { Value = league.Id } } })
            await delete.ExecuteNonQueryAsync(cancellation);
        await transaction.CommitAsync(cancellation);
    }

    private static League Read(NpgsqlDataReader reader) => new(reader.GetGuid(0), reader.GetString(1), reader.GetString(2),
        reader.GetString(3), reader.GetGuid(4), reader.GetFieldValue<DateTimeOffset>(5));
}

/// <summary>Keeps leagues in memory, for tests. <see cref="Names"/> stands in for profiles.</summary>
public sealed class InMemoryLeagueStore(TimeProvider? time = null, Func<Guid, string?>? profileName = null) : ILeagueStore
{
    private readonly Lock _lock = new();
    private readonly List<League> _leagues = [];
    private readonly List<(Guid LeagueId, Guid UserId, DateTimeOffset JoinedAt)> _members = [];
    private readonly TimeProvider _time = time ?? TimeProvider.System;
    public Dictionary<Guid, string> Names { get; } = [];

    public Task<League> Create(Guid ownerId, string name, string game, CancellationToken cancellation)
    {
        lock (_lock)
        {
            var league = new League(Guid.NewGuid(), FriendRules.NewCode(), name, game, ownerId, _time.GetUtcNow());
            _leagues.Add(league);
            _members.Add((league.Id, ownerId, league.CreatedAt));
            return Task.FromResult(league);
        }
    }

    public Task<League?> Find(string code, CancellationToken cancellation)
    {
        lock (_lock) return Task.FromResult(_leagues.FirstOrDefault(league => league.Code == code));
    }

    public Task<IReadOnlyList<League>> ForUser(Guid userId, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult<IReadOnlyList<League>>(_leagues
                .Where(league => _members.Any(member => member.LeagueId == league.Id && member.UserId == userId))
                .OrderByDescending(league => league.CreatedAt).ToArray());
    }

    public Task<IReadOnlyList<LeagueMember>> Members(Guid leagueId, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult<IReadOnlyList<LeagueMember>>(_members.Where(member => member.LeagueId == leagueId)
                .Select(member => new LeagueMember(member.UserId, profileName?.Invoke(member.UserId) ?? Names.GetValueOrDefault(member.UserId, "Играч"), null, null, null, member.JoinedAt))
                .ToArray());
    }

    public Task<bool> IsMember(Guid leagueId, Guid userId, CancellationToken cancellation)
    {
        lock (_lock) return Task.FromResult(_members.Any(member => member.LeagueId == leagueId && member.UserId == userId));
    }

    public Task<JoinResult> Join(League league, Guid userId, CancellationToken cancellation)
    {
        lock (_lock)
        {
            if (_members.Any(member => member.LeagueId == league.Id && member.UserId == userId)) return Task.FromResult(JoinResult.AlreadyMember);
            if (_members.Count(member => member.LeagueId == league.Id) >= LeagueRules.MaxMembers) return Task.FromResult(JoinResult.Full);
            if (_members.Count(member => member.UserId == userId) >= LeagueRules.MaxJoined) return Task.FromResult(JoinResult.TooMany);
            _members.Add((league.Id, userId, _time.GetUtcNow()));
            return Task.FromResult(JoinResult.Joined);
        }
    }

    public Task<bool> Remove(Guid leagueId, Guid userId, CancellationToken cancellation)
    {
        lock (_lock) return Task.FromResult(_members.RemoveAll(member => member.LeagueId == leagueId && member.UserId == userId) > 0);
    }

    public Task Delete(League league, CancellationToken cancellation)
    {
        lock (_lock)
        {
            _leagues.RemoveAll(item => item.Id == league.Id);
            _members.RemoveAll(member => member.LeagueId == league.Id);
            return Task.CompletedTask;
        }
    }
}
