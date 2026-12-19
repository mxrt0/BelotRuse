using System.Collections.Concurrent;
using System.Text.Json;
using Npgsql;

namespace BelotRuse.Api.Accounts;

public interface IProfileStore
{
    /// <summary>Returns the player's profile, creating an empty one on first use.</summary>
    Task<Profile> GetOrCreate(Guid userId, CancellationToken cancellation);

    Task Save(Guid userId, Profile profile, CancellationToken cancellation);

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
            insert into public.profiles (user_id, display_name, settings) values ($1, $2, $3::jsonb)
            on conflict (user_id) do update set display_name = excluded.display_name, settings = excluded.settings, updated_at = now()
            """);
        command.Parameters.Add(new() { Value = userId });
        command.Parameters.Add(new() { Value = profile.DisplayName });
        command.Parameters.Add(new() { Value = JsonSerializer.Serialize(profile.Settings, ProfileRules.Json) });
        await command.ExecuteNonQueryAsync(cancellation);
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
    private long _clock;

    /// <summary>The saved name, or null; the other in-memory stores use it where Postgres joins profiles.</summary>
    public string? DisplayName(Guid userId) =>
        _profiles.TryGetValue(userId, out var profile) && profile.DisplayName.Length > 0 ? profile.DisplayName : null;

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
        return Task.CompletedTask;
    }

    public Task Save(Guid userId, Profile profile, CancellationToken cancellation)
    {
        _profiles[userId] = profile;
        return Task.CompletedTask;
    }
}
