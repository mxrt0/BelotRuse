-- A player blocked by another: never seated together in quick match, no friend requests or invites
-- between them, and the blocker never sees their reactions. Deleting either account removes the row.
create table if not exists public.blocks (
    user_id uuid not null references auth.users (id) on delete cascade,
    blocked_id uuid not null references auth.users (id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (user_id, blocked_id),
    check (user_id <> blocked_id)
);

create index if not exists blocks_blocked on public.blocks (blocked_id);

alter table public.blocks enable row level security;
