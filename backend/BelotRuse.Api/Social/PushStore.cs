using System.Buffers.Text;
using Npgsql;

namespace BelotRuse.Api.Social;

/// <summary>One browser that receives notifications: the address its maker gave it, the keys to encrypt for it, and the language it reads.</summary>
public sealed record PushSubscription(string Endpoint, string P256dh, string Auth, string Language = PushRules.Bulgarian);

/// <summary>What a device is told about.</summary>
public sealed record PushChoices(bool Invites, bool Messages, bool Cups)
{
    [System.Text.Json.Serialization.JsonIgnore]
    public bool Any => Invites || Messages || Cups;
}

public enum PushKind { Invites, Messages, Cups }

public static class PushRules
{
    /// <summary>Devices kept per player; the oldest goes when another is added.</summary>
    public const int MaxDevices = 10;
    private const int MaxEndpoint = 1000;
    public const string Bulgarian = "bg", English = "en";

    /// <summary>One of the site's languages; Bulgarian for anything else, such as a page from before there were two.</summary>
    public static string Language(string? language) => language == English ? English : Bulgarian;

    // The push services of Chrome (and Edge on Android), Firefox, Edge and Safari. The server sends requests to these
    // addresses, so nothing else a client names is accepted.
    private static readonly string[] Hosts = ["fcm.googleapis.com", "web.push.apple.com"];
    private static readonly string[] Domains = [".push.services.mozilla.com", ".notify.windows.com", ".push.apple.com"];

    public static bool IsPushService(string? endpoint) =>
        endpoint is { Length: <= MaxEndpoint } && Uri.TryCreate(endpoint, UriKind.Absolute, out var uri)
        && uri.Scheme == Uri.UriSchemeHttps && uri.IsDefaultPort && uri.UserInfo.Length == 0
        && (Hosts.Contains(uri.IdnHost) || Domains.Any(domain => uri.IdnHost.EndsWith(domain, StringComparison.Ordinal)));

    /// <summary>A subscription the server can really use: a known push service, a key on the curve and a 16-byte secret.</summary>
    public static bool IsValid(PushSubscription subscription) =>
        IsPushService(subscription.Endpoint)
        && Decode(subscription.P256dh, PushCrypto.KeyLength) is { } key && PushCrypto.IsPublicKey(key)
        && Decode(subscription.Auth, PushCrypto.AuthLength) is not null;

    /// <summary>Base64url bytes of exactly this length, or null.</summary>
    public static byte[]? Decode(string? text, int length)
    {
        if (text is null || text.Length > 100) return null;
        try { return Base64Url.DecodeFromChars(text) is { } bytes && bytes.Length == length ? bytes : null; }
        catch (FormatException) { return null; }
    }
}

public interface IPushStore
{
    /// <summary>Adds a device or changes what it is told about. A browser belongs to whoever turned it on last.</summary>
    Task Save(Guid userId, PushSubscription subscription, PushChoices choices, CancellationToken cancellation);
    /// <summary>What this player's device is told about; null when it isn't theirs or is off.</summary>
    Task<PushChoices?> Choices(Guid userId, string endpoint, CancellationToken cancellation);
    /// <summary>The player changed the site's language on this device.</summary>
    Task SetLanguage(Guid userId, string endpoint, string language, CancellationToken cancellation);
    Task Remove(Guid userId, string endpoint, CancellationToken cancellation);
    /// <summary>The push service says this browser is gone.</summary>
    Task Forget(string endpoint, CancellationToken cancellation);
    Task<IReadOnlyList<PushSubscription>> Devices(Guid userId, PushKind kind, CancellationToken cancellation);
    /// <summary>Which of these players have a device that takes this kind.</summary>
    Task<IReadOnlyList<Guid>> Reachable(IReadOnlyCollection<Guid> userIds, PushKind kind, CancellationToken cancellation);
    Task<IReadOnlyList<(Guid UserId, PushSubscription Device)>> CupDevices(CancellationToken cancellation);
    /// <summary>True for the first caller only, so a restart never sends a cup's reminder twice.</summary>
    Task<bool> ClaimReminder(string cupId, CancellationToken cancellation);
    /// <summary>Each of the player's devices by what it is told about, for their data export.</summary>
    Task<IReadOnlyList<PushChoices>> Export(Guid userId, CancellationToken cancellation);
}

public sealed class PostgresPushStore(NpgsqlDataSource database) : IPushStore
{
    private static string Column(PushKind kind) => kind switch
    {
        PushKind.Invites => "invites",
        PushKind.Messages => "messages",
        _ => "cups"
    };

    private NpgsqlCommand Command(string sql, params object[] values)
    {
        var command = database.CreateCommand(sql);
        foreach (var value in values) command.Parameters.Add(new() { Value = value });
        return command;
    }

    public async Task Save(Guid userId, PushSubscription subscription, PushChoices choices, CancellationToken cancellation)
    {
        await using (var save = Command("""
            insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, invites, messages, cups, language)
            values ($1, $2, $3, $4, $5, $6, $7, $8)
            on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
                invites = excluded.invites, messages = excluded.messages, cups = excluded.cups, language = excluded.language
            """, userId, subscription.Endpoint, subscription.P256dh, subscription.Auth, choices.Invites, choices.Messages, choices.Cups, subscription.Language))
            await save.ExecuteNonQueryAsync(cancellation);
        await using var trim = Command($"""
            delete from public.push_subscriptions where user_id = $1 and endpoint <> $2 and id not in (
                select id from public.push_subscriptions where user_id = $1 and endpoint <> $2 order by id desc limit {PushRules.MaxDevices - 1})
            """, userId, subscription.Endpoint);
        await trim.ExecuteNonQueryAsync(cancellation);
    }

    public async Task<PushChoices?> Choices(Guid userId, string endpoint, CancellationToken cancellation)
    {
        await using var command = Command("select invites, messages, cups from public.push_subscriptions where user_id = $1 and endpoint = $2", userId, endpoint);
        return (await ReadChoices(command, cancellation)).FirstOrDefault();
    }

    public async Task SetLanguage(Guid userId, string endpoint, string language, CancellationToken cancellation)
    {
        await using var command = Command("update public.push_subscriptions set language = $3 where user_id = $1 and endpoint = $2 and language <> $3", userId, endpoint, language);
        await command.ExecuteNonQueryAsync(cancellation);
    }

    public async Task Remove(Guid userId, string endpoint, CancellationToken cancellation)
    {
        await using var command = Command("delete from public.push_subscriptions where user_id = $1 and endpoint = $2", userId, endpoint);
        await command.ExecuteNonQueryAsync(cancellation);
    }

    public async Task Forget(string endpoint, CancellationToken cancellation)
    {
        await using var command = Command("delete from public.push_subscriptions where endpoint = $1", endpoint);
        await command.ExecuteNonQueryAsync(cancellation);
    }

    public async Task<IReadOnlyList<PushSubscription>> Devices(Guid userId, PushKind kind, CancellationToken cancellation)
    {
        await using var command = Command($"select endpoint, p256dh, auth, language from public.push_subscriptions where user_id = $1 and {Column(kind)}", userId);
        List<PushSubscription> list = [];
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation)) list.Add(new(reader.GetString(0), reader.GetString(1), reader.GetString(2), reader.GetString(3)));
        return list;
    }

    public async Task<IReadOnlyList<Guid>> Reachable(IReadOnlyCollection<Guid> userIds, PushKind kind, CancellationToken cancellation)
    {
        if (userIds.Count == 0) return [];
        await using var command = Command($"select distinct user_id from public.push_subscriptions where user_id = any($1) and {Column(kind)}", userIds.ToArray());
        List<Guid> list = [];
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation)) list.Add(reader.GetGuid(0));
        return list;
    }

    public async Task<IReadOnlyList<(Guid UserId, PushSubscription Device)>> CupDevices(CancellationToken cancellation)
    {
        await using var command = Command("select user_id, endpoint, p256dh, auth, language from public.push_subscriptions where cups");
        List<(Guid, PushSubscription)> list = [];
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation)) list.Add((reader.GetGuid(0), new(reader.GetString(1), reader.GetString(2), reader.GetString(3), reader.GetString(4))));
        return list;
    }

    public async Task<bool> ClaimReminder(string cupId, CancellationToken cancellation)
    {
        await using var command = Command("insert into public.cup_reminders (cup_id) values ($1) on conflict do nothing", cupId);
        return await command.ExecuteNonQueryAsync(cancellation) == 1;
    }

    public async Task<IReadOnlyList<PushChoices>> Export(Guid userId, CancellationToken cancellation)
    {
        await using var command = Command("select invites, messages, cups from public.push_subscriptions where user_id = $1 order by id", userId);
        return await ReadChoices(command, cancellation);
    }

    private static async Task<IReadOnlyList<PushChoices>> ReadChoices(NpgsqlCommand command, CancellationToken cancellation)
    {
        List<PushChoices> list = [];
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation)) list.Add(new(reader.GetBoolean(0), reader.GetBoolean(1), reader.GetBoolean(2)));
        return list;
    }
}

/// <summary>Test accounts and tests: the same behaviour, kept in memory.</summary>
public sealed class InMemoryPushStore : IPushStore
{
    private readonly Lock _lock = new();
    // Oldest first, like the ids in Postgres.
    private readonly List<(Guid UserId, PushSubscription Device, PushChoices Choices)> _devices = [];
    private readonly HashSet<string> _reminded = [];

    private static bool Takes(PushChoices choices, PushKind kind) => kind switch
    {
        PushKind.Invites => choices.Invites,
        PushKind.Messages => choices.Messages,
        _ => choices.Cups
    };

    public Task Save(Guid userId, PushSubscription subscription, PushChoices choices, CancellationToken cancellation)
    {
        lock (_lock)
        {
            var at = _devices.FindIndex(item => item.Device.Endpoint == subscription.Endpoint);
            if (at >= 0) _devices[at] = (userId, subscription, choices);
            else _devices.Add((userId, subscription, choices));
            var others = _devices.Where(item => item.UserId == userId && item.Device.Endpoint != subscription.Endpoint).ToArray();
            foreach (var old in others.SkipLast(PushRules.MaxDevices - 1)) _devices.Remove(old);
        }
        return Task.CompletedTask;
    }

    public Task<PushChoices?> Choices(Guid userId, string endpoint, CancellationToken cancellation)
    {
        lock (_lock) return Task.FromResult(_devices.FirstOrDefault(item => item.UserId == userId && item.Device.Endpoint == endpoint).Choices)!;
    }

    public Task SetLanguage(Guid userId, string endpoint, string language, CancellationToken cancellation)
    {
        lock (_lock)
        {
            var at = _devices.FindIndex(item => item.UserId == userId && item.Device.Endpoint == endpoint);
            if (at >= 0) _devices[at] = _devices[at] with { Device = _devices[at].Device with { Language = language } };
        }
        return Task.CompletedTask;
    }

    public Task Remove(Guid userId, string endpoint, CancellationToken cancellation)
    {
        lock (_lock) _devices.RemoveAll(item => item.UserId == userId && item.Device.Endpoint == endpoint);
        return Task.CompletedTask;
    }

    public Task Forget(string endpoint, CancellationToken cancellation)
    {
        lock (_lock) _devices.RemoveAll(item => item.Device.Endpoint == endpoint);
        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<PushSubscription>> Devices(Guid userId, PushKind kind, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult<IReadOnlyList<PushSubscription>>(_devices.Where(item => item.UserId == userId && Takes(item.Choices, kind)).Select(item => item.Device).ToArray());
    }

    public Task<IReadOnlyList<Guid>> Reachable(IReadOnlyCollection<Guid> userIds, PushKind kind, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult<IReadOnlyList<Guid>>(_devices.Where(item => userIds.Contains(item.UserId) && Takes(item.Choices, kind)).Select(item => item.UserId).Distinct().ToArray());
    }

    public Task<IReadOnlyList<(Guid UserId, PushSubscription Device)>> CupDevices(CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult<IReadOnlyList<(Guid, PushSubscription)>>(_devices.Where(item => item.Choices.Cups).Select(item => (item.UserId, item.Device)).ToArray());
    }

    public Task<bool> ClaimReminder(string cupId, CancellationToken cancellation)
    {
        lock (_lock) return Task.FromResult(_reminded.Add(cupId));
    }

    public Task<IReadOnlyList<PushChoices>> Export(Guid userId, CancellationToken cancellation)
    {
        lock (_lock) return Task.FromResult<IReadOnlyList<PushChoices>>(_devices.Where(item => item.UserId == userId).Select(item => item.Choices).ToArray());
    }
}
