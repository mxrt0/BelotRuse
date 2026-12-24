-- Browsers that receive notifications, one row per device, with what each is told about. A row goes when the player
-- turns notifications off or signs out there, when the push service says the browser is gone, or with the account.
create table if not exists public.push_subscriptions (
    id bigint generated always as identity primary key,
    user_id uuid not null references auth.users (id) on delete cascade,
    endpoint text not null unique check (char_length(endpoint) <= 1000),
    p256dh text not null check (char_length(p256dh) <= 100),
    auth text not null check (char_length(auth) <= 100),
    invites boolean not null,
    messages boolean not null,
    cups boolean not null,
    created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;

-- Cups whose reminder has gone out, so a restart doesn't send it again.
create table if not exists public.cup_reminders (
    cup_id text primary key,
    sent_at timestamptz not null default now()
);

alter table public.cup_reminders enable row level security;
