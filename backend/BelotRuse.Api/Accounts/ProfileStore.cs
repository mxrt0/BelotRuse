using System.Collections.Concurrent;
using System.Text.Json;
using Npgsql;

namespace BelotRuse.Api.Accounts;

public interface IProfileStore
{
    /// <summary>Returns the player's profile, creating an empty one on first use.</summary>
    Task<Profile> GetOrCreate(Guid userId, CancellationToken cancellation);

    Task Save(Guid userId, Profile profile, CancellationToken cancellation);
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

    public Task<Profile> GetOrCreate(Guid userId, CancellationToken cancellation) =>
        Task.FromResult(_profiles.GetOrAdd(userId, Profile.Empty));

    public Task Save(Guid userId, Profile profile, CancellationToken cancellation)
    {
        _profiles[userId] = profile;
        return Task.CompletedTask;
    }
}
