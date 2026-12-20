using BelotRuse.Api.Accounts;
using BelotRuse.Api.Rooms;
using Npgsql;

namespace BelotRuse.Api.Social;

/// <summary>One message between two friends. Text is plain text; the client never renders it as HTML.</summary>
public sealed record DirectMessage(long Id, Guid FromId, Guid ToId, string Text, DateTimeOffset SentUtc, bool Read);

/// <summary>A friend you have messages with: the newest message and how many of theirs you haven't read.</summary>
public sealed record Conversation(Guid FriendId, DirectMessage Last, int Unread);

/// <summary>Limits for friend messages. Mirrored in frontend/src/services/messages.ts.</summary>
public static class MessageRules
{
    public const int MaxLength = 500;
    public const int PageSize = 50;
    public const int PerDay = 200;
    public static readonly TimeSpan MinimumGap = TimeSpan.FromSeconds(1);
    public static readonly TimeSpan Retention = TimeSpan.FromDays(30);

    public const string Empty = "Съобщението е празно.";
    public const string TooLong = "Съобщението е до 500 знака.";
    public const string Offensive = "Моля, избери други думи.";
    public const string TooFast = "Пишеш твърде бързо. Изчакай малко.";
    public const string DailyLimit = "Днес изпрати твърде много съобщения. Опитай утре.";
    public const string NotFriends = "Можеш да пишеш само на приятели.";

    /// <summary>Cleans a message like the table chat does, or throws with the reason in Bulgarian.</summary>
    public static string Check(string? text)
    {
        var clean = TableChat.Clean(text);
        if (clean.Length == 0) throw new InvalidOperationException(Empty);
        if (clean.Length > MaxLength) throw new InvalidOperationException(TooLong);
        if (NameFilter.IsOffensive(clean)) throw new InvalidOperationException(Offensive);
        return clean;
    }
}

public interface IMessageStore
{
    Task<DirectMessage> Add(Guid from, Guid to, string text, CancellationToken cancellation);
    /// <summary>Messages between two players, oldest first: the newest page, or the page before a message id.</summary>
    Task<IReadOnlyList<DirectMessage>> Between(Guid a, Guid b, long? before, CancellationToken cancellation);
    Task<IReadOnlyList<Conversation>> Conversations(Guid userId, CancellationToken cancellation);
    Task MarkRead(Guid userId, Guid friendId, CancellationToken cancellation);
    /// <summary>How many messages a player sent since a time, for the daily limit.</summary>
    Task<int> SentSince(Guid userId, DateTimeOffset since, CancellationToken cancellation);
    /// <summary>Deletes everything older than the cutoff; returns how many went.</summary>
    Task<int> DeleteBefore(DateTimeOffset cutoff, CancellationToken cancellation);
    /// <summary>Every stored message a player sent or received, for their data export.</summary>
    Task<IReadOnlyList<DirectMessage>> Export(Guid userId, CancellationToken cancellation);
}

public sealed class PostgresMessageStore(NpgsqlDataSource database) : IMessageStore
{
    private const string Columns = "id, sender_id, recipient_id, body, sent_at, read_at is not null";

    public async Task<DirectMessage> Add(Guid from, Guid to, string text, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand(
            $"insert into public.direct_messages (sender_id, recipient_id, body) values ($1, $2, $3) returning {Columns}");
        command.Parameters.Add(new() { Value = from });
        command.Parameters.Add(new() { Value = to });
        command.Parameters.Add(new() { Value = text });
        return (await Read(command, cancellation))[0];
    }

    public async Task<IReadOnlyList<DirectMessage>> Between(Guid a, Guid b, long? before, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand($"""
            select * from (
                select {Columns} from public.direct_messages
                where ((sender_id = $1 and recipient_id = $2) or (sender_id = $2 and recipient_id = $1))
                  and ($3::bigint is null or id < $3)
                order by id desc limit {MessageRules.PageSize}
            ) page order by id
            """);
        command.Parameters.Add(new() { Value = a });
        command.Parameters.Add(new() { Value = b });
        command.Parameters.Add(new() { Value = (object?)before ?? DBNull.Value, NpgsqlDbType = NpgsqlTypes.NpgsqlDbType.Bigint });
        return await Read(command, cancellation);
    }

    public async Task<IReadOnlyList<Conversation>> Conversations(Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand($"""
            with mine as (
                select *, case when sender_id = $1 then recipient_id else sender_id end as friend_id
                from public.direct_messages where sender_id = $1 or recipient_id = $1
            ), last as (
                select distinct on (friend_id) friend_id, {Columns} from mine order by friend_id, id desc
            )
            select last.*, (select count(*) from mine where mine.friend_id = last.friend_id and mine.recipient_id = $1 and mine.read_at is null)::int
            from last order by last.id desc
            """);
        command.Parameters.Add(new() { Value = userId });
        List<Conversation> list = [];
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation))
            list.Add(new Conversation(reader.GetGuid(0), new DirectMessage(reader.GetInt64(1), reader.GetGuid(2), reader.GetGuid(3),
                reader.GetString(4), reader.GetFieldValue<DateTimeOffset>(5), reader.GetBoolean(6)), reader.GetInt32(7)));
        return list;
    }

    public async Task MarkRead(Guid userId, Guid friendId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand(
            "update public.direct_messages set read_at = now() where recipient_id = $1 and sender_id = $2 and read_at is null");
        command.Parameters.Add(new() { Value = userId });
        command.Parameters.Add(new() { Value = friendId });
        await command.ExecuteNonQueryAsync(cancellation);
    }

    public async Task<int> SentSince(Guid userId, DateTimeOffset since, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("select count(*)::int from public.direct_messages where sender_id = $1 and sent_at >= $2");
        command.Parameters.Add(new() { Value = userId });
        command.Parameters.Add(new() { Value = since });
        return await command.ExecuteScalarAsync(cancellation) is int count ? count : 0;
    }

    public async Task<int> DeleteBefore(DateTimeOffset cutoff, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("delete from public.direct_messages where sent_at < $1");
        command.Parameters.Add(new() { Value = cutoff });
        return await command.ExecuteNonQueryAsync(cancellation);
    }

    public async Task<IReadOnlyList<DirectMessage>> Export(Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand(
            $"select {Columns} from public.direct_messages where sender_id = $1 or recipient_id = $1 order by id");
        command.Parameters.Add(new() { Value = userId });
        return await Read(command, cancellation);
    }

    private static async Task<IReadOnlyList<DirectMessage>> Read(NpgsqlCommand command, CancellationToken cancellation)
    {
        List<DirectMessage> list = [];
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation))
            list.Add(new DirectMessage(reader.GetInt64(0), reader.GetGuid(1), reader.GetGuid(2), reader.GetString(3),
                reader.GetFieldValue<DateTimeOffset>(4), reader.GetBoolean(5)));
        return list;
    }
}

/// <summary>Test accounts and tests: the same behaviour, kept in memory.</summary>
public sealed class InMemoryMessageStore(TimeProvider time) : IMessageStore
{
    private readonly Lock _lock = new();
    private readonly List<DirectMessage> _messages = [];
    private long _next;

    public Task<DirectMessage> Add(Guid from, Guid to, string text, CancellationToken cancellation)
    {
        lock (_lock)
        {
            var message = new DirectMessage(++_next, from, to, text, time.GetUtcNow(), false);
            _messages.Add(message);
            return Task.FromResult(message);
        }
    }

    public Task<IReadOnlyList<DirectMessage>> Between(Guid a, Guid b, long? before, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult<IReadOnlyList<DirectMessage>>(_messages
                .Where(message => Pair(message, a, b) && (before is null || message.Id < before))
                .TakeLast(MessageRules.PageSize).ToArray());
    }

    public Task<IReadOnlyList<Conversation>> Conversations(Guid userId, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult<IReadOnlyList<Conversation>>(_messages
                .Where(message => message.FromId == userId || message.ToId == userId)
                .GroupBy(message => message.FromId == userId ? message.ToId : message.FromId)
                .Select(group => new Conversation(group.Key, group.Last(), group.Count(message => message.ToId == userId && !message.Read)))
                .OrderByDescending(conversation => conversation.Last.Id).ToArray());
    }

    public Task MarkRead(Guid userId, Guid friendId, CancellationToken cancellation)
    {
        lock (_lock)
            for (var i = 0; i < _messages.Count; i++)
                if (_messages[i].ToId == userId && _messages[i].FromId == friendId) _messages[i] = _messages[i] with { Read = true };
        return Task.CompletedTask;
    }

    public Task<int> SentSince(Guid userId, DateTimeOffset since, CancellationToken cancellation)
    {
        lock (_lock) return Task.FromResult(_messages.Count(message => message.FromId == userId && message.SentUtc >= since));
    }

    public Task<int> DeleteBefore(DateTimeOffset cutoff, CancellationToken cancellation)
    {
        lock (_lock) return Task.FromResult(_messages.RemoveAll(message => message.SentUtc < cutoff));
    }

    public Task<IReadOnlyList<DirectMessage>> Export(Guid userId, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult<IReadOnlyList<DirectMessage>>(_messages.Where(message => message.FromId == userId || message.ToId == userId).ToArray());
    }

    private static bool Pair(DirectMessage message, Guid a, Guid b) =>
        (message.FromId == a && message.ToId == b) || (message.FromId == b && message.ToId == a);
}

/// <summary>
/// Sends friend messages: checks the friendship and blocks, cleans the text and applies the limits, stores it,
/// and returns it for the hub to deliver. One instance, so the one-second gap is kept in memory.
/// </summary>
public sealed class Messenger(IMessageStore store, IFriendStore friends, BlockList blocks, TimeProvider time)
{
    private readonly Lock _lock = new();
    private readonly Dictionary<Guid, DateTimeOffset> _lastSent = [];

    public async Task<DirectMessage> Send(Guid from, Guid to, string? text, CancellationToken cancellation)
    {
        var clean = MessageRules.Check(text);
        if (!await CanTalk(from, to, cancellation)) throw new InvalidOperationException(MessageRules.NotFriends);
        var now = time.GetUtcNow();
        lock (_lock)
        {
            if (_lastSent.TryGetValue(from, out var last) && now - last < MessageRules.MinimumGap)
                throw new InvalidOperationException(MessageRules.TooFast);
            _lastSent[from] = now;
        }
        if (await store.SentSince(from, now.AddDays(-1), cancellation) >= MessageRules.PerDay)
            throw new InvalidOperationException(MessageRules.DailyLimit);
        return await store.Add(from, to, clean, cancellation);
    }

    /// <summary>Messages need an accepted friendship and no block either way. Blocking also ends the friendship.</summary>
    public async Task<bool> CanTalk(Guid a, Guid b, CancellationToken cancellation)
    {
        if (a == b || !await friends.AreFriends(a, b, cancellation)) return false;
        await blocks.Load(a, cancellation);
        return !blocks.Apart(a, b);
    }
}

/// <summary>Deletes friend messages older than 30 days, once an hour.</summary>
public sealed class MessageCleanup(IMessageStore store, TimeProvider time, ILogger<MessageCleanup> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromHours(1), time);
        do
        {
            try { await store.DeleteBefore(time.GetUtcNow() - MessageRules.Retention, stoppingToken); }
            catch (Exception error) when (error is not OperationCanceledException)
            {
                logger.LogWarning(error, "Could not delete old messages.");
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
