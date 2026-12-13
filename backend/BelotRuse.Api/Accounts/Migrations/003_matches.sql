-- Finished Belote matches and poker tournaments with at least one signed-in player.
create table if not exists public.matches (
    id bigint generated always as identity primary key,
    game text not null check (game in ('belote', 'poker')),
    finished_at timestamptz not null default now(),
    has_bots boolean not null,
    summary jsonb not null default '{}'::jsonb
);

-- One row per seat. Guests and bots keep their name but no user id.
create table if not exists public.match_players (
    match_id bigint not null references public.matches (id) on delete cascade,
    seat smallint not null,
    user_id uuid references auth.users (id) on delete set null,
    name text not null check (char_length(name) <= 24),
    is_bot boolean not null,
    team smallint,
    place smallint not null,
    primary key (match_id, seat)
);

create index if not exists match_players_user on public.match_players (user_id, match_id desc) where user_id is not null;

alter table public.matches enable row level security;
alter table public.match_players enable row level security;
