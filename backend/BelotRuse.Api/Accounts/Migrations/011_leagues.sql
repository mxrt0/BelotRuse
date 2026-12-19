-- Private leagues: a premium owner's group of friends with a monthly table for one game.
-- Seasons are stored like cups (public.cups / cup_entries) under ids such as 'league-ABCDEFGH-2027-01'.
create table if not exists public.leagues (
    id uuid primary key default gen_random_uuid(),
    code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
    name text not null check (char_length(name) between 2 and 30),
    game text not null check (game in ('belote', 'santase')),
    owner_id uuid not null references auth.users (id) on delete cascade,
    created_at timestamptz not null default now()
);

create index if not exists leagues_owner on public.leagues (owner_id);

create table if not exists public.league_members (
    league_id uuid not null references public.leagues (id) on delete cascade,
    user_id uuid not null references auth.users (id) on delete cascade,
    joined_at timestamptz not null default now(),
    primary key (league_id, user_id)
);

create index if not exists league_members_user on public.league_members (user_id);

alter table public.leagues enable row level security;
alter table public.league_members enable row level security;
