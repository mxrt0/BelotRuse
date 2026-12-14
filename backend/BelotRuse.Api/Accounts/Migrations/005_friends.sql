-- Friend codes: one short code per signed-in player, shared to add them as a friend.
create table if not exists public.friend_codes (
    user_id uuid primary key references auth.users (id) on delete cascade,
    code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$')
);

-- A friend request becomes a friendship when the other player accepts it.
create table if not exists public.friendships (
    requester uuid not null references auth.users (id) on delete cascade,
    addressee uuid not null references auth.users (id) on delete cascade,
    accepted boolean not null default false,
    created_at timestamptz not null default now(),
    accepted_at timestamptz,
    primary key (requester, addressee),
    check (requester <> addressee)
);

-- One row per pair, whichever side asked first.
create unique index if not exists friendships_pair on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index if not exists friendships_addressee on public.friendships (addressee);

alter table public.friend_codes enable row level security;
alter table public.friendships enable row level security;
