-- Weekly cups. A cup is a time window from configuration (Cups:Schedule); its id is the game and the
-- local start date, such as 'belote-2026-12-20'. Rows appear with the first game played in it.
create table if not exists public.cups (
    id text primary key,
    game text not null check (game in ('belote', 'santase')),
    starts_at timestamptz not null,
    ends_at timestamptz not null,
    finalized_at timestamptz
);

-- Each signed-in player's running score in a cup: 2 per win, 3 for a win straight after a win.
create table if not exists public.cup_entries (
    cup_id text not null references public.cups (id) on delete cascade,
    user_id uuid not null references auth.users (id) on delete cascade,
    points integer not null default 0,
    games integer not null default 0,
    wins integer not null default 0,
    streak integer not null default 0,
    last_game_at timestamptz not null default now(),
    primary key (cup_id, user_id)
);

create index if not exists cup_entries_standings on public.cup_entries (cup_id, points desc, wins desc, games, last_game_at);

-- The top three of a finished cup. prize_days is premium time, used once premium exists.
create table if not exists public.cup_awards (
    cup_id text not null references public.cups (id) on delete cascade,
    user_id uuid not null references auth.users (id) on delete cascade,
    place smallint not null check (place between 1 and 3),
    prize_days smallint not null default 0,
    awarded_at timestamptz not null default now(),
    primary key (cup_id, user_id)
);

create index if not exists cup_awards_user on public.cup_awards (user_id, awarded_at desc);

alter table public.cups enable row level security;
alter table public.cup_entries enable row level security;
alter table public.cup_awards enable row level security;
