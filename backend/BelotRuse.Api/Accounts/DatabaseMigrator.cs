using Npgsql;

namespace BelotRuse.Api.Accounts;

/// <summary>
/// Applies the embedded Accounts/Migrations/*.sql files in name order and records each one in
/// public.schema_migrations, so a new table is just a new numbered file.
/// </summary>
public sealed class DatabaseMigrator(NpgsqlDataSource database, ILogger<DatabaseMigrator> logger) : BackgroundService
{
    private const long LockKey = 0x42656c6f74; // Keeps two instances from migrating at once.

    public static IReadOnlyList<(string Id, string Sql)> Embedded()
    {
        var assembly = typeof(DatabaseMigrator).Assembly;
        const string prefix = "BelotRuse.Api.Accounts.Migrations.";
        return assembly.GetManifestResourceNames()
            .Where(name => name.StartsWith(prefix, StringComparison.Ordinal) && name.EndsWith(".sql", StringComparison.Ordinal))
            .Order(StringComparer.Ordinal)
            .Select(name =>
            {
                using var reader = new StreamReader(assembly.GetManifestResourceStream(name)!);
                return (name[prefix.Length..^4], reader.ReadToEnd());
            })
            .ToList();
    }

    public static IEnumerable<(string Id, string Sql)> Pending(IEnumerable<(string Id, string Sql)> all, IReadOnlySet<string> applied) =>
        all.Where(migration => !applied.Contains(migration.Id)).OrderBy(migration => migration.Id, StringComparer.Ordinal);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // The games never wait for the database: on failure, retry in the background.
        for (var attempt = 1; !stoppingToken.IsCancellationRequested; attempt++)
        {
            try
            {
                await Migrate(stoppingToken);
                return;
            }
            catch (Exception error) when (error is not OperationCanceledException)
            {
                logger.LogError(error, "Database migration attempt {Attempt} failed.", attempt);
                await Task.Delay(TimeSpan.FromSeconds(Math.Min(300, 10 * attempt)), stoppingToken);
            }
        }
    }

    private async Task Migrate(CancellationToken cancellation)
    {
        await using var connection = await database.OpenConnectionAsync(cancellation);
        await using var transaction = await connection.BeginTransactionAsync(cancellation);
        await Execute(connection, $"select pg_advisory_xact_lock({LockKey})", cancellation);
        await Execute(connection, """
            create table if not exists public.schema_migrations (id text primary key, applied_at timestamptz not null default now());
            alter table public.schema_migrations enable row level security;
            """, cancellation);

        var applied = new HashSet<string>(StringComparer.Ordinal);
        await using (var command = new NpgsqlCommand("select id from public.schema_migrations", connection))
        await using (var reader = await command.ExecuteReaderAsync(cancellation))
            while (await reader.ReadAsync(cancellation)) applied.Add(reader.GetString(0));

        foreach (var (id, sql) in Pending(Embedded(), applied))
        {
            await Execute(connection, sql, cancellation);
            await using var record = new NpgsqlCommand("insert into public.schema_migrations (id) values ($1)", connection)
                { Parameters = { new() { Value = id } } };
            await record.ExecuteNonQueryAsync(cancellation);
            logger.LogInformation("Applied database migration {Migration}.", id);
        }

        await transaction.CommitAsync(cancellation);
    }

    private static async Task Execute(NpgsqlConnection connection, string sql, CancellationToken cancellation)
    {
        await using var command = new NpgsqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync(cancellation);
    }
}
