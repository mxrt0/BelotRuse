using Npgsql;

namespace BelotRuse.Api.Accounts;

/// <summary>A report one player makes about another from a table.</summary>
public static class ReportRules
{
    /// <summary>Insults or harassment, an offensive name or photo, reaction spam, unfair play.</summary>
    public static readonly IReadOnlySet<string> Reasons = new HashSet<string>(StringComparer.Ordinal) { "abuse", "name", "spam", "cheating", "chat" };

    /// <summary>Reports one player may make in a day; a repeat about the same person that day is ignored.</summary>
    public const int DailyLimit = 10;

    public const string LimitReached = "Днес изпрати твърде много сигнали. Опитай утре.";

    public static void Validate(string reason)
    {
        if (!Reasons.Contains(reason)) throw new ArgumentException("Невалидна причина.", nameof(reason));
    }
}

public enum ReportResult { Saved, AlreadyReported, LimitReached }

/// <summary>A report as its author sees it in their data export: not who it was about.</summary>
public sealed record MadeReport(string Game, string Reason, DateTimeOffset At);

public interface IReportStore
{
    Task<ReportResult> Add(Guid reporter, Guid reported, string game, string reason, CancellationToken cancellation);
    /// <summary>The reports this player made, newest first, for their data export.</summary>
    Task<IReadOnlyList<MadeReport>> Made(Guid reporter, CancellationToken cancellation);
}

public sealed class PostgresReportStore(NpgsqlDataSource database, TimeProvider time) : IReportStore
{
    public async Task<ReportResult> Add(Guid reporter, Guid reported, string game, string reason, CancellationToken cancellation)
    {
        var since = time.GetUtcNow().AddDays(-1);
        await using var check = database.CreateCommand("""
            select count(*), count(*) filter (where reported_id = $2)
            from public.reports where reporter_id = $1 and created_at > $3
            """);
        check.Parameters.Add(new() { Value = reporter });
        check.Parameters.Add(new() { Value = reported });
        check.Parameters.Add(new() { Value = since });
        await using (var reader = await check.ExecuteReaderAsync(cancellation))
        {
            await reader.ReadAsync(cancellation);
            if (reader.GetInt64(1) > 0) return ReportResult.AlreadyReported;
            if (reader.GetInt64(0) >= ReportRules.DailyLimit) return ReportResult.LimitReached;
        }

        await using var insert = database.CreateCommand(
            "insert into public.reports (reporter_id, reported_id, game, reason) values ($1, $2, $3, $4)");
        insert.Parameters.Add(new() { Value = reporter });
        insert.Parameters.Add(new() { Value = reported });
        insert.Parameters.Add(new() { Value = game });
        insert.Parameters.Add(new() { Value = reason });
        await insert.ExecuteNonQueryAsync(cancellation);
        return ReportResult.Saved;
    }

    public async Task<IReadOnlyList<MadeReport>> Made(Guid reporter, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand(
            "select game, reason, created_at from public.reports where reporter_id = $1 order by created_at desc");
        command.Parameters.Add(new() { Value = reporter });
        var reports = new List<MadeReport>();
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation))
            reports.Add(new MadeReport(reader.GetString(0), reader.GetString(1), reader.GetFieldValue<DateTimeOffset>(2)));
        return reports;
    }
}

/// <summary>Keeps reports in memory: guest-only runs and tests.</summary>
public sealed class InMemoryReportStore(TimeProvider time) : IReportStore
{
    private readonly Lock _lock = new();
    public List<(Guid Reporter, Guid Reported, string Game, string Reason, DateTimeOffset At)> Reports { get; } = [];

    public Task<ReportResult> Add(Guid reporter, Guid reported, string game, string reason, CancellationToken cancellation)
    {
        lock (_lock)
        {
            var since = time.GetUtcNow().AddDays(-1);
            var today = Reports.Where(report => report.Reporter == reporter && report.At > since).ToList();
            if (today.Any(report => report.Reported == reported)) return Task.FromResult(ReportResult.AlreadyReported);
            if (today.Count >= ReportRules.DailyLimit) return Task.FromResult(ReportResult.LimitReached);
            Reports.Add((reporter, reported, game, reason, time.GetUtcNow()));
            return Task.FromResult(ReportResult.Saved);
        }
    }

    public Task<IReadOnlyList<MadeReport>> Made(Guid reporter, CancellationToken cancellation)
    {
        lock (_lock)
            return Task.FromResult<IReadOnlyList<MadeReport>>(Reports.Where(report => report.Reporter == reporter)
                .OrderByDescending(report => report.At).Select(report => new MadeReport(report.Game, report.Reason, report.At)).ToArray());
    }
}
