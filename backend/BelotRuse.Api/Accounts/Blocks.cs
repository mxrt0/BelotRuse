using Npgsql;

namespace BelotRuse.Api.Accounts;

/// <summary>Who a player blocked, and who blocked them.</summary>
public sealed record BlockSets(IReadOnlyCollection<Guid> Blocked, IReadOnlyCollection<Guid> BlockedBy);

public interface IBlockStore
{
    Task<BlockSets> Load(Guid userId, CancellationToken cancellation);
    /// <summary>Returns false when the target is not an account.</summary>
    Task<bool> Block(Guid userId, Guid other, CancellationToken cancellation);
    Task<bool> Unblock(Guid userId, Guid other, CancellationToken cancellation);
    /// <summary>The people this player blocked, newest first, as the friends page shows people.</summary>
    Task<IReadOnlyList<FriendPerson>> List(Guid userId, CancellationToken cancellation);
}

public sealed class PostgresBlockStore(NpgsqlDataSource database) : IBlockStore
{
    public async Task<BlockSets> Load(Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand(
            "select blocked_id, true from public.blocks where user_id = $1 union all select user_id, false from public.blocks where blocked_id = $1");
        command.Parameters.Add(new() { Value = userId });
        List<Guid> blocked = [], blockedBy = [];
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation))
            (reader.GetBoolean(1) ? blocked : blockedBy).Add(reader.GetGuid(0));
        return new BlockSets(blocked, blockedBy);
    }

    public async Task<bool> Block(Guid userId, Guid other, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("""
            insert into public.blocks (user_id, blocked_id)
            select $1, $2 where exists (select 1 from auth.users where id = $2)
            on conflict do nothing
            """);
        command.Parameters.Add(new() { Value = userId });
        command.Parameters.Add(new() { Value = other });
        await command.ExecuteNonQueryAsync(cancellation);
        await using var check = database.CreateCommand("select exists (select 1 from public.blocks where user_id = $1 and blocked_id = $2)");
        check.Parameters.Add(new() { Value = userId });
        check.Parameters.Add(new() { Value = other });
        return await check.ExecuteScalarAsync(cancellation) is true;
    }

    public async Task<bool> Unblock(Guid userId, Guid other, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("delete from public.blocks where user_id = $1 and blocked_id = $2");
        command.Parameters.Add(new() { Value = userId });
        command.Parameters.Add(new() { Value = other });
        return await command.ExecuteNonQueryAsync(cancellation) > 0;
    }

    public async Task<IReadOnlyList<FriendPerson>> List(Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("""
            select b.blocked_id,
                coalesce(nullif(pr.display_name, ''),
                    (select mp.name from public.match_players mp where mp.user_id = b.blocked_id order by mp.match_id desc limit 1), 'Играч'),
                pr.settings ->> 'avatar', pr.settings ->> 'color',
                (select (extract(epoch from a.updated_at) * 1000)::bigint from public.avatars a where a.user_id = b.blocked_id)
            from public.blocks b left join public.profiles pr on pr.user_id = b.blocked_id
            where b.user_id = $1
            order by b.created_at desc
            """);
        command.Parameters.Add(new() { Value = userId });
        var people = new List<FriendPerson>();
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation))
            people.Add(new FriendPerson(reader.GetGuid(0), reader.GetString(1),
                reader.IsDBNull(2) ? null : reader.GetString(2), reader.IsDBNull(3) ? null : reader.GetString(3),
                reader.IsDBNull(4) ? null : PhotoRules.Url(reader.GetGuid(0), reader.GetInt64(4)), null));
        return people;
    }
}

public sealed class InMemoryBlockStore : IBlockStore
{
    private readonly Lock _lock = new();
    private readonly List<(Guid User, Guid Blocked)> _rows = [];

    public Task<BlockSets> Load(Guid userId, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult(new BlockSets(
                _rows.Where(row => row.User == userId).Select(row => row.Blocked).ToArray(),
                _rows.Where(row => row.Blocked == userId).Select(row => row.User).ToArray()));
    }

    public Task<bool> Block(Guid userId, Guid other, CancellationToken cancellation)
    {
        lock (_lock)
        {
            if (!_rows.Contains((userId, other))) _rows.Insert(0, (userId, other));
            return Task.FromResult(true);
        }
    }

    public Task<bool> Unblock(Guid userId, Guid other, CancellationToken cancellation)
    {
        lock (_lock) return Task.FromResult(_rows.Remove((userId, other)));
    }

    public Task<IReadOnlyList<FriendPerson>> List(Guid userId, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult<IReadOnlyList<FriendPerson>>(_rows.Where(row => row.User == userId)
                .Select(row => new FriendPerson(row.Blocked, "Играч", null, null, null, null)).ToArray());
    }
}

/// <summary>
/// Blocks kept in memory once loaded, so room code can check them under its lock without waiting on the database.
/// A player's sets load when they sign in at a table, join quick match or open the social hub.
/// </summary>
public sealed class BlockList(IBlockStore store)
{
    private sealed class Entry(BlockSets sets)
    {
        public readonly HashSet<Guid> Blocked = [.. sets.Blocked];
        public readonly HashSet<Guid> BlockedBy = [.. sets.BlockedBy];
    }

    private readonly Lock _lock = new();
    private readonly Dictionary<Guid, Entry> _entries = [];

    public async Task Load(Guid userId, CancellationToken cancellation = default)
    {
        lock (_lock) if (_entries.ContainsKey(userId)) return;
        var sets = await store.Load(userId, cancellation);
        lock (_lock) _entries.TryAdd(userId, new Entry(sets));
    }

    /// <summary>True when either player blocked the other. Needs at least one of them loaded.</summary>
    public bool Apart(Guid? a, Guid? b)
    {
        if (a is not { } first || b is not { } second || first == second) return false;
        lock (_lock)
        {
            if (_entries.TryGetValue(first, out var entry)) return entry.Blocked.Contains(second) || entry.BlockedBy.Contains(second);
            return _entries.TryGetValue(second, out entry) && (entry.Blocked.Contains(first) || entry.BlockedBy.Contains(first));
        }
    }

    /// <summary>True when the viewer blocked the other player (the viewer must be loaded).</summary>
    public bool HasBlocked(Guid? viewer, Guid? other)
    {
        if (viewer is not { } me || other is not { } them) return false;
        lock (_lock) return _entries.TryGetValue(me, out var entry) && entry.Blocked.Contains(them);
    }

    public async Task<bool> Block(Guid userId, Guid other, CancellationToken cancellation = default)
    {
        if (userId == other || !await store.Block(userId, other, cancellation)) return false;
        lock (_lock)
        {
            if (_entries.TryGetValue(userId, out var mine)) mine.Blocked.Add(other);
            if (_entries.TryGetValue(other, out var theirs)) theirs.BlockedBy.Add(userId);
        }
        return true;
    }

    public async Task<bool> Unblock(Guid userId, Guid other, CancellationToken cancellation = default)
    {
        var removed = await store.Unblock(userId, other, cancellation);
        lock (_lock)
        {
            if (_entries.TryGetValue(userId, out var mine)) mine.Blocked.Remove(other);
            if (_entries.TryGetValue(other, out var theirs)) theirs.BlockedBy.Remove(userId);
        }
        return removed;
    }

    public Task<IReadOnlyList<FriendPerson>> List(Guid userId, CancellationToken cancellation) => store.List(userId, cancellation);
}
