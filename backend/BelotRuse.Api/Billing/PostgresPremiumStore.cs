using Npgsql;

namespace BelotRuse.Api.Billing;

public sealed class PostgresPremiumStore(NpgsqlDataSource database) : IPremiumStore
{
    public async Task<PremiumStatus> Status(Guid userId, CancellationToken cancellation)
    {
        var subscriptions = new List<SubscriptionState>();
        var prizes = new List<PrizeGrant>();
        await using var batch = database.CreateBatch();
        batch.BatchCommands.Add(new NpgsqlBatchCommand("select status, period_ends_at, cancel_at, started_at, ended_at from public.subscriptions where user_id = $1")
            { Parameters = { new() { Value = userId } } });
        batch.BatchCommands.Add(new NpgsqlBatchCommand("select awarded_at, prize_days from public.cup_awards where user_id = $1 and prize_days > 0")
            { Parameters = { new() { Value = userId } } });
        await using var reader = await batch.ExecuteReaderAsync(cancellation);
        while (await reader.ReadAsync(cancellation))
            subscriptions.Add(new SubscriptionState(reader.GetString(0),
                reader.IsDBNull(1) ? null : reader.GetFieldValue<DateTimeOffset>(1),
                reader.IsDBNull(2) ? null : reader.GetFieldValue<DateTimeOffset>(2),
                reader.IsDBNull(3) ? null : reader.GetFieldValue<DateTimeOffset>(3),
                reader.IsDBNull(4) ? null : reader.GetFieldValue<DateTimeOffset>(4)));
        await reader.NextResultAsync(cancellation);
        while (await reader.ReadAsync(cancellation))
            prizes.Add(new PrizeGrant(reader.GetFieldValue<DateTimeOffset>(0), reader.GetInt16(1)));
        return PremiumRules.Combine(subscriptions, prizes);
    }

    public async Task<bool> Apply(SubscriptionEvent change, CancellationToken cancellation)
    {
        await using var connection = await database.OpenConnectionAsync(cancellation);
        await using var transaction = await connection.BeginTransactionAsync(cancellation);
        await using (var seen = new NpgsqlCommand(
            "insert into public.billing_events (event_id, event_type) values ($1, $2) on conflict do nothing", connection, transaction)
            { Parameters = { new() { Value = change.EventId }, new() { Value = change.EventType } } })
            if (await seen.ExecuteNonQueryAsync(cancellation) == 0) return false;

        // The account comes from the first notification's custom data and never changes afterwards.
        // A newer notification replaces an older one; one that arrives late changes nothing.
        await using var upsert = new NpgsqlCommand("""
            insert into public.subscriptions as s (id, user_id, customer_id, status, price_id, period_ends_at, cancel_at, last_event_at, started_at, ended_at)
            select $1, $2, $3, $4, $5, $6, $7, $8, $9, $10
            where $2::uuid is not null and exists (select 1 from auth.users u where u.id = $2::uuid)
               or exists (select 1 from public.subscriptions x where x.id = $1)
            on conflict (id) do update set
                customer_id = excluded.customer_id, status = excluded.status, price_id = excluded.price_id,
                period_ends_at = excluded.period_ends_at, cancel_at = excluded.cancel_at,
                started_at = coalesce(excluded.started_at, s.started_at),
                ended_at = case when excluded.ended_at is null then null else coalesce(s.ended_at, excluded.ended_at) end,
                last_event_at = excluded.last_event_at, updated_at = now()
            where s.last_event_at < excluded.last_event_at
            """, connection, transaction)
        {
            Parameters =
            {
                new() { Value = change.SubscriptionId },
                new() { Value = (object?)change.UserId ?? DBNull.Value, NpgsqlDbType = NpgsqlTypes.NpgsqlDbType.Uuid },
                new() { Value = change.CustomerId },
                new() { Value = change.Status },
                new() { Value = (object?)change.PriceId ?? DBNull.Value, NpgsqlDbType = NpgsqlTypes.NpgsqlDbType.Text },
                new() { Value = (object?)change.PeriodEndsAt ?? DBNull.Value, NpgsqlDbType = NpgsqlTypes.NpgsqlDbType.TimestampTz },
                new() { Value = (object?)change.CancelAt ?? DBNull.Value, NpgsqlDbType = NpgsqlTypes.NpgsqlDbType.TimestampTz },
                new() { Value = change.OccurredAt },
                new() { Value = (object?)change.StartedAt ?? DBNull.Value, NpgsqlDbType = NpgsqlTypes.NpgsqlDbType.TimestampTz },
                new() { Value = (object?)change.EndedAt ?? DBNull.Value, NpgsqlDbType = NpgsqlTypes.NpgsqlDbType.TimestampTz }
            }
        };
        var changed = await upsert.ExecuteNonQueryAsync(cancellation) > 0;
        await transaction.CommitAsync(cancellation);
        return changed;
    }

    public async Task<(string CustomerId, string SubscriptionId)?> Customer(Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand(
            "select customer_id, id from public.subscriptions where user_id = $1 order by last_event_at desc limit 1");
        command.Parameters.Add(new() { Value = userId });
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        return await reader.ReadAsync(cancellation) ? (reader.GetString(0), reader.GetString(1)) : null;
    }

    public async Task<bool> HasBillingSubscription(Guid userId, CancellationToken cancellation)
    {
        await using var command = database.CreateCommand("""
            select exists (select 1 from public.subscriptions where user_id = $1
                and status in ('active', 'trialing', 'past_due', 'paused') and cancel_at is null)
            """);
        command.Parameters.Add(new() { Value = userId });
        return await command.ExecuteScalarAsync(cancellation) is true;
    }
}
