-- Belote ratings (Elo) for signed-in players. Only bot-free Belote matches change them.
create table if not exists public.ratings (
    user_id uuid not null references auth.users (id) on delete cascade,
    game text not null check (game in ('belote', 'poker')),
    rating integer not null,
    peak integer not null,
    games integer not null,
    updated_at timestamptz not null default now(),
    primary key (user_id, game)
);

create index if not exists ratings_game_rating on public.ratings (game, rating desc);

alter table public.ratings enable row level security;

-- How much each signed-in player's rating moved in that match, for the history list.
alter table public.match_players add column if not exists rating_change smallint;
