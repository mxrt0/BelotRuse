using System.Collections.Concurrent;
using System.Text.Json;
using Npgsql;

namespace BelotRuse.Api.Accounts;

public interface IProfileStore
{
    /// <summary>Returns the player's profile, creating an empty one on first use.</summary>
    Task<Profile> GetOrCreate(Guid userId, CancellationToken cancellation);

    /// <summary>Saves the settings. The name is used only when the account has none yet, made to fit the rules and to be unique.</summary>
    Task Save(Guid userId, Profile profile, CancellationToken cancellation);

    /// <summary>Changes the name (already checked by <see cref="NameRules"/>) unless someone has it or the last change was too recent.</summary>
    Task<NameChange> Rename(Guid userId, string name, DateTimeOffset now, CancellationToken cancellation);

    /// <summary>The player's page address and who may open it; creates the profile on first use.</summary>
    Task<ProfileAddress> Address(Guid userId, CancellationToken cancellation);
    Task SetVisibility(Guid userId, string visibility, CancellationToken cancellation);
    Task<FoundProfile?> FindPublic(Guid publicId, CancellationToken cancellation);
    /// <summary>The page addresses of several players at once, for lists. Players without a profile are left out.</summary>
    Task<IReadOnlyDictionary<Guid, Guid>> PublicIds(IReadOnlyCollection<Guid> userIds, CancellationToken cancellation);

    /// <summary>The current photo's version, or null when the player has none.</summary>
    Task<long?> PhotoVersion(Guid userId, CancellationToken cancellation);

    Task<StoredPhoto?> GetPhoto(Guid userId, CancellationToken cancellation);

    /// <summary>Stores the photo and returns its new version.</summary>
    Task<long> SavePhoto(Guid userId, byte[] data, string contentType, CancellationToken cancellation);

    Task DeletePhoto(Guid userId, CancellationToken cancellation);

    /// <summary>Deletes the sign-in account itself; its profile and photo go with it.</summary>
    Task DeleteAccount(Guid userId, CancellationToken cancellation);
}

public sealed class PostgresProfileStore(NpgsqlDataSource database) : IProfileStore
{
    public async Task<Profile> GetOrCreate(Guid userId, CancellationToken cancellation)
    {
        await using var batch = database.CreateBatch();
        batch.BatchCommands.Add(new NpgsqlBatchCommand("insert into public.profiles (user_id) values ($1) on conflict (user_id) do nothing")
            { Parameters = { new() { Value = userId } } });
        batch.BatchCommands.Add(new NpgsqlBatchCommand("select display_name, settings::text from public.profiles where user_id = $1")
            { Parameters = { new() { Value = userId } } });
        await using var reader = await batch.ExecuteReaderAsync(cancellation);
        if (!await reader.ReadAsync(cancellation)) return Profile.Empty;
        var settings = Deserialize(reader.GetString(1));
        return new Profile(reader.GetString(0), settings);
    }

    public async Task Save(Guid userId, Profile profile, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("""
            insert into public.profiles (user_id, settings) values ($1, $2::jsonb)
            on conflict (user_id) do update set settings = excluded.settings, updated_at = now()
            returning display_name
            """);
        command.Parameters.Add(new() { Value = userId });
        command.Parameters.Add(new() { Value = JsonSerializer.Serialize(profile.Settings, ProfileRules.Json) });
        if (await command.ExecuteScalarAsync(cancellation) is not "") return;
        for (var attempt = 0; ; attempt++)
        {
            await using var first = database.CreateCommand("update public.profiles set display_name = $2 where user_id = $1 and display_name = ''");
            first.Parameters.Add(new() { Value = userId });
            first.Parameters.Add(new() { Value = NameRules.Automatic(profile.DisplayName, attempt) });
            try { await first.ExecuteNonQueryAsync(cancellation); return; }
            catch (PostgresException error) when (error.SqlState == PostgresErrorCodes.UniqueViolation && attempt < 20) { }
        }
    }

    public async Task<NameChange> Rename(Guid userId, string name, DateTimeOffset now, CancellationToken cancellation)
    {
        var next = now.AddDays(NameRules.ChangeDays);
        // One statement decides, so two tabs can't both change it and two players can't both get the name.
        await using var command = database.CreateCommand("""
            insert into public.profiles as pr (user_id, display_name, name_changed_at) values ($1, $2, $3)
            on conflict (user_id) do update set display_name = excluded.display_name, name_changed_at = excluded.name_changed_at, updated_at = now()
            where pr.name_changed_at is null or pr.name_changed_at <= $4
            """);
        command.Parameters.Add(new() { Value = userId });
        command.Parameters.Add(new() { Value = name });
        command.Parameters.Add(new() { Value = now });
        command.Parameters.Add(new() { Value = now.AddDays(-NameRules.ChangeDays) });
        try
        {
            if (await command.ExecuteNonQueryAsync(cancellation) > 0) return new NameChange(NameResult.Changed, next);
        }
        catch (PostgresException error) when (error.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            return new NameChange(NameResult.Taken, null);
        }
        return new NameChange(NameResult.TooSoon, (await Address(userId, cancellation)).NameChangedAt?.AddDays(NameRules.ChangeDays));
    }

    public async Task<ProfileAddress> Address(Guid userId, CancellationToken cancellation)
    {
        await using var batch = database.CreateBatch();
        batch.BatchCommands.Add(new NpgsqlBatchCommand("insert into public.profiles (user_id) values ($1) on conflict (user_id) do nothing")
            { Parameters = { new() { Value = userId } } });
        batch.BatchCommands.Add(new NpgsqlBatchCommand("select public_id, visibility, name_changed_at from public.profiles where user_id = $1")
            { Parameters = { new() { Value = userId } } });
        await using var reader = await batch.ExecuteReaderAsync(cancellation);
        await reader.ReadAsync(cancellation);
        return new ProfileAddress(reader.GetGuid(0), reader.IsDBNull(1) ? null : reader.GetString(1))
            { NameChangedAt = reader.IsDBNull(2) ? null : reader.GetFieldValue<DateTimeOffset>(2) };
    }

    public async Task SetVisibility(Guid userId, string visibility, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("""
            insert into public.profiles (user_id, visibility) values ($1, $2)
            on conflict (user_id) do update set visibility = excluded.visibility, updated_at = now()
            """);
        command.Parameters.Add(new() { Value = userId });
        command.Parameters.Add(new() { Value = visibility });
        await command.ExecuteNonQueryAsync(cancellation);
    }

    public async Task<FoundProfile?> FindPublic(Guid publicId, CancellationToken cancellation)
    {
        // A name never chosen falls back to the one last played under, as in the other lists.
        await using var command = database.CreateCommand($"""
            select pr.user_id, coalesce(nullif(pr.display_name, ''),
                    (select mp.name from public.match_players mp where mp.user_id = pr.user_id order by mp.match_id desc limit 1), '{ProfileRules.Unnamed}'),
                pr.settings ->> 'avatar', pr.settings ->> 'color',
                (select (extract(epoch from a.updated_at) * 1000)::bigint from public.avatars a where a.user_id = pr.user_id), pr.visibility
            from public.profiles pr where pr.public_id = $1
            """);
        command.Parameters.Add(new() { Value = publicId });
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        if (!await reader.ReadAsync(cancellation)) return null;
        string? Text(int column) => reader.IsDBNull(column) ? null : reader.GetString(column);
        return new FoundProfile(reader.GetGuid(0), reader.GetString(1), Text(2), Text(3), reader.IsDBNull(4) ? null : reader.GetInt64(4), Text(5));
    }

    public async Task<IReadOnlyDictionary<Guid, Guid>> PublicIds(IReadOnlyCollection<Guid> userIds, CancellationToken cancellation)
    {
        var found = new Dictionary<Guid, Guid>();
        if (userIds.Count == 0) return found;
        await using var command = database.CreateCommand("select user_id, public_id from public.profiles where user_id = any($1)");
        command.Parameters.Add(new() { Value = userIds.ToArray() });
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation)) found[reader.GetGuid(0)] = reader.GetGuid(1);
        return found;
    }

    public async Task<long?> PhotoVersion(Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand(
            "select (extract(epoch from updated_at) * 1000)::bigint from public.avatars where user_id = $1");
        command.Parameters.Add(new() { Value = userId });
        return await command.ExecuteScalarAsync(cancellation) is long version ? version : null;
    }

    public async Task<StoredPhoto?> GetPhoto(Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand(
            "select image, content_type, (extract(epoch from updated_at) * 1000)::bigint from public.avatars where user_id = $1");
        command.Parameters.Add(new() { Value = userId });
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        if (!await reader.ReadAsync(cancellation)) return null;
        return new StoredPhoto(reader.GetFieldValue<byte[]>(0), reader.GetString(1), reader.GetInt64(2));
    }

    public async Task<long> SavePhoto(Guid userId, byte[] data, string contentType, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("""
            insert into public.avatars (user_id, image, content_type) values ($1, $2, $3)
            on conflict (user_id) do update set image = excluded.image, content_type = excluded.content_type, updated_at = now()
            returning (extract(epoch from updated_at) * 1000)::bigint
            """);
        command.Parameters.Add(new() { Value = userId });
        command.Parameters.Add(new() { Value = data });
        command.Parameters.Add(new() { Value = contentType });
        return (long)(await command.ExecuteScalarAsync(cancellation))!;
    }

    public async Task DeletePhoto(Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("delete from public.avatars where user_id = $1");
        command.Parameters.Add(new() { Value = userId });
        await command.ExecuteNonQueryAsync(cancellation);
    }

    public async Task DeleteAccount(Guid userId, CancellationToken cancellation)
    {
        // Profiles and avatars reference auth.users with "on delete cascade"; match_players with "set null".
        await using var command = database.CreateCommand("delete from auth.users where id = $1");
        command.Parameters.Add(new() { Value = userId });
        await command.ExecuteNonQueryAsync(cancellation);
    }

    // Rows written by an older version may hold keys this one no longer knows; drop them instead of failing.
    private static ProfileSettings Deserialize(string json)
    {
        try { return JsonSerializer.Deserialize<ProfileSettings>(json, ProfileRules.Json) ?? new ProfileSettings(); }
        catch (JsonException) { return new ProfileSettings(); }
    }
}

/// <summary>Keeps profiles in memory. Used by tests.</summary>
public sealed class InMemoryProfileStore : IProfileStore
{
    private readonly ConcurrentDictionary<Guid, Profile> _profiles = new();
    private readonly ConcurrentDictionary<Guid, StoredPhoto> _photos = new();
    private readonly ConcurrentDictionary<Guid, ProfileAddress> _addresses = new();
    private readonly Lock _names = new();
    private long _clock;

    /// <summary>The saved name, or null; the other in-memory stores use it where Postgres joins profiles.</summary>
    public string? DisplayName(Guid userId) =>
        _profiles.TryGetValue(userId, out var profile) && profile.DisplayName.Length > 0 ? profile.DisplayName : null;

    public Task<ProfileAddress> Address(Guid userId, CancellationToken cancellation) =>
        Task.FromResult(_addresses.GetOrAdd(userId, _ => new ProfileAddress(Guid.NewGuid(), null)));

    public async Task SetVisibility(Guid userId, string visibility, CancellationToken cancellation) =>
        _addresses[userId] = await Address(userId, cancellation) with { Visibility = visibility };

    public Task<FoundProfile?> FindPublic(Guid publicId, CancellationToken cancellation)
    {
        var (userId, address) = _addresses.FirstOrDefault(item => item.Value.PublicId == publicId);
        var settings = _profiles.GetValueOrDefault(userId, Profile.Empty).Settings;
        return Task.FromResult(address is null ? null : new FoundProfile(userId, DisplayName(userId) ?? ProfileRules.Unnamed,
            settings.Avatar, settings.Color, _photos.GetValueOrDefault(userId)?.Version, address.Visibility));
    }

    public Task<IReadOnlyDictionary<Guid, Guid>> PublicIds(IReadOnlyCollection<Guid> userIds, CancellationToken cancellation) =>
        Task.FromResult<IReadOnlyDictionary<Guid, Guid>>(userIds.Distinct().Where(_addresses.ContainsKey).ToDictionary(id => id, id => _addresses[id].PublicId));

    public Task<long?> PhotoVersion(Guid userId, CancellationToken cancellation) =>
        Task.FromResult(_photos.TryGetValue(userId, out var photo) ? photo.Version : (long?)null);

    public Task<StoredPhoto?> GetPhoto(Guid userId, CancellationToken cancellation) =>
        Task.FromResult(_photos.GetValueOrDefault(userId));

    public Task<long> SavePhoto(Guid userId, byte[] data, string contentType, CancellationToken cancellation)
    {
        var version = Interlocked.Increment(ref _clock);
        _photos[userId] = new StoredPhoto(data, contentType, version);
        return Task.FromResult(version);
    }

    public Task DeletePhoto(Guid userId, CancellationToken cancellation)
    {
        _photos.TryRemove(userId, out _);
        return Task.CompletedTask;
    }

    public Task<Profile> GetOrCreate(Guid userId, CancellationToken cancellation) =>
        Task.FromResult(_profiles.GetOrAdd(userId, Profile.Empty));

    public bool Has(Guid userId) => _profiles.ContainsKey(userId) || _photos.ContainsKey(userId);

    public Task DeleteAccount(Guid userId, CancellationToken cancellation)
    {
        _profiles.TryRemove(userId, out _);
        _photos.TryRemove(userId, out _);
        _addresses.TryRemove(userId, out _);
        return Task.CompletedTask;
    }

    public Task Save(Guid userId, Profile profile, CancellationToken cancellation)
    {
        lock (_names)
        {
            var name = DisplayName(userId);
            for (var attempt = 0; name is null; attempt++)
                if (NameRules.Automatic(profile.DisplayName, attempt) is var free && !Taken(free, userId)) name = free;
            _profiles[userId] = profile with { DisplayName = name };
        }
        return Task.CompletedTask;
    }

    public async Task<NameChange> Rename(Guid userId, string name, DateTimeOffset now, CancellationToken cancellation)
    {
        var address = await Address(userId, cancellation);
        lock (_names)
        {
            var next = address.NameChangedAt?.AddDays(NameRules.ChangeDays);
            if (next > now) return new NameChange(NameResult.TooSoon, next);
            if (Taken(name, userId)) return new NameChange(NameResult.Taken, null);
            _profiles[userId] = _profiles.GetValueOrDefault(userId, Profile.Empty) with { DisplayName = name };
            _addresses[userId] = _addresses[userId] with { NameChangedAt = now };
            return new NameChange(NameResult.Changed, now.AddDays(NameRules.ChangeDays));
        }
    }

    private bool Taken(string name, Guid except) =>
        _profiles.Any(item => item.Key != except && string.Equals(item.Value.DisplayName, name, StringComparison.OrdinalIgnoreCase));
}
