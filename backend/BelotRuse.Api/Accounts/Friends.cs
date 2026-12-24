using System.Collections.Concurrent;
using System.Security.Cryptography;
using Npgsql;

namespace BelotRuse.Api.Accounts;

/// <summary>Another player as a friend list shows them. Only friends and people you played with ever see an Id.</summary>
public sealed record FriendPerson(Guid Id, string Name, string? Avatar, string? Color, string? Photo, int? Rating)
{
    /// <summary>The address of their page (Players.cs).</summary>
    public Guid? PlayerId { get; init; }
}

public enum FriendRelation { None, Friends, Requested, Incoming }

public sealed record FriendsData(string Code, IReadOnlyList<FriendPerson> Friends, IReadOnlyList<FriendPerson> Incoming,
    IReadOnlyList<FriendPerson> Outgoing, IReadOnlyList<FriendPerson> Suggestions);

public enum FriendRequestResult { Requested, Accepted, AlreadyRequested, AlreadyFriends, NotFound, Self, TooManyFriends, TooManyRequests }

public static class FriendRules
{
    public const int MaxFriends = 200;
    public const int MaxOutgoing = 20;
    public const int Suggestions = 10;
    public const int SuggestionDays = 60;
    public const int CodeLength = 8;
    // The same unambiguous alphabet as room codes.
    public const string CodeCharacters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    public static string NewCode() => string.Create(CodeLength, 0, (span, _) =>
    {
        for (var index = 0; index < span.Length; index++)
            span[index] = CodeCharacters[RandomNumberGenerator.GetInt32(CodeCharacters.Length)];
    });

    /// <summary>A typed or pasted code in canonical form ("abcd efgh" → "ABCDEFGH"), or null if it can't be one.</summary>
    public static string? Normalize(string? code)
    {
        if (code is null) return null;
        var compact = new string(code.Where(character => !char.IsWhiteSpace(character) && character != '-').ToArray()).ToUpperInvariant();
        return compact.Length == CodeLength && compact.All(CodeCharacters.Contains) ? compact : null;
    }
}

public interface IFriendStore
{
    /// <summary>The player's friend code, created on first use.</summary>
    Task<string> Code(Guid userId, CancellationToken cancellation);
    Task<Guid?> FindByCode(string code, CancellationToken cancellation);
    Task<FriendsData> List(Guid userId, CancellationToken cancellation);
    /// <summary>Sends a request, or accepts the other player's pending request to you.</summary>
    Task<FriendRequestResult> Request(Guid from, Guid to, CancellationToken cancellation);
    Task<bool> Accept(Guid userId, Guid requester, CancellationToken cancellation);
    /// <summary>Removes a friend, declines a request or cancels your own.</summary>
    Task<bool> Remove(Guid userId, Guid other, CancellationToken cancellation);
    Task<bool> AreFriends(Guid a, Guid b, CancellationToken cancellation);
    Task<FriendRelation> Relation(Guid me, Guid other, CancellationToken cancellation);
    Task<IReadOnlyList<Guid>> FriendIds(Guid userId, CancellationToken cancellation);
    Task<bool> PlayedTogether(Guid a, Guid b, CancellationToken cancellation);
}

public sealed class PostgresFriendStore(NpgsqlDataSource database) : IFriendStore
{
    public async Task<string> Code(Guid userId, CancellationToken cancellation)
    {
        for (var attempt = 0; ; attempt++)
        {
            await using var command = database.CreateCommand("""
                with created as (
                    insert into public.friend_codes (user_id, code) values ($1, $2) on conflict (user_id) do nothing returning code
                )
                select code from created union all select code from public.friend_codes where user_id = $1 limit 1
                """);
            command.Parameters.Add(new() { Value = userId });
            command.Parameters.Add(new() { Value = FriendRules.NewCode() });
            try
            {
                return (string)(await command.ExecuteScalarAsync(cancellation))!;
            }
            catch (PostgresException error) when (error.SqlState == PostgresErrorCodes.UniqueViolation && attempt < 5)
            {
                // Another player already has this code; try a new one.
            }
        }
    }

    public async Task<Guid?> FindByCode(string code, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("select user_id from public.friend_codes where code = $1");
        command.Parameters.Add(new() { Value = code });
        return await command.ExecuteScalarAsync(cancellation) is Guid id ? id : null;
    }

    public async Task<FriendsData> List(Guid userId, CancellationToken cancellation)
    {
        var code = await Code(userId, cancellation);
        await using var command = database.CreateCommand($"""
            with mine as (
                select case when requester = $1 then addressee else requester end as other,
                    case when accepted then 'friend' when requester = $1 then 'outgoing' else 'incoming' end as kind,
                    coalesce(accepted_at, created_at) as at
                from public.friendships where requester = $1 or addressee = $1
            ), recent as (
                select distinct on (o.user_id) o.user_id as other, 'suggestion' as kind, m.finished_at as at
                from public.match_players me
                    join public.matches m on m.id = me.match_id
                    join public.match_players o on o.match_id = me.match_id and o.user_id is not null and o.user_id <> $1
                where me.user_id = $1 and m.finished_at > now() - interval '{FriendRules.SuggestionDays} days'
                    and not exists (select 1 from mine where mine.other = o.user_id)
                order by o.user_id, m.finished_at desc
            ), everyone as (
                select * from mine
                union all (select * from recent order by at desc limit {FriendRules.Suggestions})
            )
            select e.other, e.kind,
                coalesce(nullif(pr.display_name, ''),
                    (select mp.name from public.match_players mp where mp.user_id = e.other order by mp.match_id desc limit 1), 'Играч'),
                pr.settings ->> 'avatar', pr.settings ->> 'color',
                (select (extract(epoch from a.updated_at) * 1000)::bigint from public.avatars a where a.user_id = e.other),
                r.rating
            from everyone e
                left join public.profiles pr on pr.user_id = e.other
                left join public.ratings r on r.user_id = e.other and r.game = 'belote'
            order by e.at desc
            """);
        command.Parameters.Add(new() { Value = userId });
        var groups = new Dictionary<string, List<FriendPerson>>
        {
            ["friend"] = [], ["incoming"] = [], ["outgoing"] = [], ["suggestion"] = []
        };
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation))
            groups[reader.GetString(1)].Add(new FriendPerson(reader.GetGuid(0), reader.GetString(2),
                reader.IsDBNull(3) ? null : reader.GetString(3), reader.IsDBNull(4) ? null : reader.GetString(4),
                reader.IsDBNull(5) ? null : PhotoRules.Url(reader.GetGuid(0), reader.GetInt64(5)), reader.IsDBNull(6) ? null : reader.GetInt32(6)));
        return new FriendsData(code, groups["friend"], groups["incoming"], groups["outgoing"], groups["suggestion"]);
    }

    public async Task<FriendRequestResult> Request(Guid from, Guid to, CancellationToken cancellation)
    {
        if (from == to) return FriendRequestResult.Self;
        await using var connection = await database.OpenConnectionAsync(cancellation);
        await using var transaction = await connection.BeginTransactionAsync(cancellation);
        // Serialise requests between the same two players so two quick taps can't both insert.
        await using (var lockPair = new NpgsqlCommand("select pg_advisory_xact_lock(hashtextextended(least($1::text, $2::text) || greatest($1::text, $2::text), 0))",
            connection, transaction) { Parameters = { new() { Value = from.ToString() }, new() { Value = to.ToString() } } })
            await lockPair.ExecuteNonQueryAsync(cancellation);

        bool? accepted = null; Guid requester = default;
        await using (var existing = new NpgsqlCommand(
            "select requester, accepted from public.friendships where (requester = $1 and addressee = $2) or (requester = $2 and addressee = $1)",
            connection, transaction) { Parameters = { new() { Value = from }, new() { Value = to } } })
        await using (var reader = await existing.ExecuteReaderAsync(cancellation))
            if (await reader.ReadAsync(cancellation)) { requester = reader.GetGuid(0); accepted = reader.GetBoolean(1); }

        if (accepted == true) return FriendRequestResult.AlreadyFriends;
        if (accepted == false && requester == from) return FriendRequestResult.AlreadyRequested;

        await using (var counts = new NpgsqlCommand("""
            select count(*) filter (where accepted), count(*) filter (where not accepted and requester = $1)
            from public.friendships where requester = $1 or addressee = $1
            """, connection, transaction) { Parameters = { new() { Value = from } } })
        await using (var reader = await counts.ExecuteReaderAsync(cancellation))
        {
            await reader.ReadAsync(cancellation);
            if (reader.GetInt64(0) >= FriendRules.MaxFriends) return FriendRequestResult.TooManyFriends;
            if (accepted is null && reader.GetInt64(1) >= FriendRules.MaxOutgoing) return FriendRequestResult.TooManyRequests;
        }

        var sql = accepted == false
            ? "update public.friendships set accepted = true, accepted_at = now() where requester = $2 and addressee = $1"
            : "insert into public.friendships (requester, addressee) values ($1, $2)";
        await using (var write = new NpgsqlCommand(sql, connection, transaction) { Parameters = { new() { Value = from }, new() { Value = to } } })
            await write.ExecuteNonQueryAsync(cancellation);
        await transaction.CommitAsync(cancellation);
        return accepted == false ? FriendRequestResult.Accepted : FriendRequestResult.Requested;
    }

    public async Task<bool> Accept(Guid userId, Guid requester, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand(
            "update public.friendships set accepted = true, accepted_at = now() where requester = $2 and addressee = $1 and not accepted");
        command.Parameters.Add(new() { Value = userId });
        command.Parameters.Add(new() { Value = requester });
        return await command.ExecuteNonQueryAsync(cancellation) > 0;
    }

    public async Task<bool> Remove(Guid userId, Guid other, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand(
            "delete from public.friendships where (requester = $1 and addressee = $2) or (requester = $2 and addressee = $1)");
        command.Parameters.Add(new() { Value = userId });
        command.Parameters.Add(new() { Value = other });
        return await command.ExecuteNonQueryAsync(cancellation) > 0;
    }

    public async Task<bool> AreFriends(Guid a, Guid b, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand(
            "select exists (select 1 from public.friendships where accepted and ((requester = $1 and addressee = $2) or (requester = $2 and addressee = $1)))");
        command.Parameters.Add(new() { Value = a });
        command.Parameters.Add(new() { Value = b });
        return (bool)(await command.ExecuteScalarAsync(cancellation))!;
    }

    public async Task<FriendRelation> Relation(Guid me, Guid other, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand(
            "select accepted, requester = $1 from public.friendships where (requester = $1 and addressee = $2) or (requester = $2 and addressee = $1)");
        command.Parameters.Add(new() { Value = me });
        command.Parameters.Add(new() { Value = other });
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        if (!await reader.ReadAsync(cancellation)) return FriendRelation.None;
        return reader.GetBoolean(0) ? FriendRelation.Friends : reader.GetBoolean(1) ? FriendRelation.Requested : FriendRelation.Incoming;
    }

    public async Task<IReadOnlyList<Guid>> FriendIds(Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand(
            "select case when requester = $1 then addressee else requester end from public.friendships where accepted and (requester = $1 or addressee = $1)");
        command.Parameters.Add(new() { Value = userId });
        var ids = new List<Guid>();
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation)) ids.Add(reader.GetGuid(0));
        return ids;
    }

    public async Task<bool> PlayedTogether(Guid a, Guid b, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand(
            "select exists (select 1 from public.match_players x join public.match_players y on y.match_id = x.match_id where x.user_id = $1 and y.user_id = $2)");
        command.Parameters.Add(new() { Value = a });
        command.Parameters.Add(new() { Value = b });
        return (bool)(await command.ExecuteScalarAsync(cancellation))!;
    }
}

/// <summary>Friends in memory, for tests. Suggestions come from an in-memory match store when one is given.</summary>
public sealed class InMemoryFriendStore(InMemoryMatchStore? matches = null, Func<Guid, string?>? profileName = null) : IFriendStore
{
    private readonly Lock _lock = new();
    private readonly Dictionary<Guid, string> _codes = [];
    private readonly List<(Guid Requester, Guid Addressee, bool Accepted, long Order)> _links = [];
    private readonly ConcurrentDictionary<Guid, string> _names = new();
    private long _order;

    public void SetName(Guid userId, string name) => _names[userId] = name;

    public Task<string> Code(Guid userId, CancellationToken cancellation)
    {
        lock (_lock)
        {
            if (!_codes.TryGetValue(userId, out var code)) _codes[userId] = code = FriendRules.NewCode();
            return Task.FromResult(code);
        }
    }

    public Task<Guid?> FindByCode(string code, CancellationToken cancellation)
    {
        lock (_lock) return Task.FromResult<Guid?>(_codes.FirstOrDefault(pair => pair.Value == code) is { Value: not null } pair ? pair.Key : null);
    }

    private FriendPerson Person(Guid id) => new(id, profileName?.Invoke(id) ?? _names.GetValueOrDefault(id, "Играч"), null, null, null, null);

    public async Task<FriendsData> List(Guid userId, CancellationToken cancellation)
    {
        var code = await Code(userId, cancellation);
        lock (_lock)
        {
            var mine = _links.Where(link => link.Requester == userId || link.Addressee == userId).OrderByDescending(link => link.Order).ToArray();
            Guid Other((Guid Requester, Guid Addressee, bool, long) link) => link.Requester == userId ? link.Addressee : link.Requester;
            var known = mine.Select(link => Other(link)).ToHashSet();
            var suggestions = (matches?.Saved ?? []).Reverse()
                .Where(match => match.Seats.Any(seat => seat.UserId == userId))
                .SelectMany(match => match.Seats.Where(seat => seat.UserId is { } id && id != userId && !known.Contains(id)).Select(seat => seat.UserId!.Value))
                .Distinct().Take(FriendRules.Suggestions).Select(Person).ToArray();
            return new FriendsData(code,
                mine.Where(link => link.Accepted).Select(link => Person(Other(link))).ToArray(),
                mine.Where(link => !link.Accepted && link.Addressee == userId).Select(link => Person(link.Requester)).ToArray(),
                mine.Where(link => !link.Accepted && link.Requester == userId).Select(link => Person(link.Addressee)).ToArray(),
                suggestions);
        }
    }

    public Task<FriendRequestResult> Request(Guid from, Guid to, CancellationToken cancellation)
    {
        if (from == to) return Task.FromResult(FriendRequestResult.Self);
        lock (_lock)
        {
            var index = _links.FindIndex(link => (link.Requester == from && link.Addressee == to) || (link.Requester == to && link.Addressee == from));
            if (index >= 0 && _links[index].Accepted) return Task.FromResult(FriendRequestResult.AlreadyFriends);
            if (index >= 0 && _links[index].Requester == from) return Task.FromResult(FriendRequestResult.AlreadyRequested);
            var mine = _links.Where(link => link.Requester == from || link.Addressee == from).ToArray();
            if (mine.Count(link => link.Accepted) >= FriendRules.MaxFriends) return Task.FromResult(FriendRequestResult.TooManyFriends);
            if (index >= 0)
            {
                _links[index] = _links[index] with { Accepted = true, Order = ++_order };
                return Task.FromResult(FriendRequestResult.Accepted);
            }
            if (mine.Count(link => !link.Accepted && link.Requester == from) >= FriendRules.MaxOutgoing)
                return Task.FromResult(FriendRequestResult.TooManyRequests);
            _links.Add((from, to, false, ++_order));
            return Task.FromResult(FriendRequestResult.Requested);
        }
    }

    public Task<bool> Accept(Guid userId, Guid requester, CancellationToken cancellation)
    {
        lock (_lock)
        {
            var index = _links.FindIndex(link => link.Requester == requester && link.Addressee == userId && !link.Accepted);
            if (index < 0) return Task.FromResult(false);
            _links[index] = _links[index] with { Accepted = true, Order = ++_order };
            return Task.FromResult(true);
        }
    }

    public Task<bool> Remove(Guid userId, Guid other, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult(_links.RemoveAll(link => (link.Requester == userId && link.Addressee == other) ||
                (link.Requester == other && link.Addressee == userId)) > 0);
    }

    public Task<bool> AreFriends(Guid a, Guid b, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult(_links.Any(link => link.Accepted &&
                ((link.Requester == a && link.Addressee == b) || (link.Requester == b && link.Addressee == a))));
    }

    public Task<FriendRelation> Relation(Guid me, Guid other, CancellationToken cancellation)
    {
        lock (_lock)
        {
            var link = _links.FirstOrDefault(link => (link.Requester == me && link.Addressee == other) || (link.Requester == other && link.Addressee == me));
            return Task.FromResult(link == default ? FriendRelation.None : link.Accepted ? FriendRelation.Friends
                : link.Requester == me ? FriendRelation.Requested : FriendRelation.Incoming);
        }
    }

    public Task<IReadOnlyList<Guid>> FriendIds(Guid userId, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult<IReadOnlyList<Guid>>(_links.Where(link => link.Accepted && (link.Requester == userId || link.Addressee == userId))
                .Select(link => link.Requester == userId ? link.Addressee : link.Requester).ToArray());
    }

    public Task<bool> PlayedTogether(Guid a, Guid b, CancellationToken cancellation) =>
        Task.FromResult((matches?.Saved ?? []).Any(match => match.Seats.Any(seat => seat.UserId == a) && match.Seats.Any(seat => seat.UserId == b)));
}
