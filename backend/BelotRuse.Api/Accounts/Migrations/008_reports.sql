-- Reports one signed-in player makes about another from a table. Reviewed by hand in the
-- Supabase dashboard for now. Deleting either account removes the report.
create table if not exists public.reports (
    id bigint generated always as identity primary key,
    reporter_id uuid not null references auth.users (id) on delete cascade,
    reported_id uuid not null references auth.users (id) on delete cascade,
    game text not null check (game in ('belote', 'santase')),
    reason text not null check (reason in ('abuse', 'name', 'spam', 'cheating')),
    created_at timestamptz not null default now(),
    check (reporter_id <> reported_id)
);

create index if not exists reports_reported on public.reports (reported_id, created_at desc);
create index if not exists reports_reporter on public.reports (reporter_id, created_at desc);

alter table public.reports enable row level security;
