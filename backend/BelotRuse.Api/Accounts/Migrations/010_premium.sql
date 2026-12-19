-- Premium subscriptions bought through Paddle. Rows come only from signed webhook notifications.
create table if not exists public.subscriptions (
    id text primary key,
    user_id uuid not null references auth.users (id) on delete cascade,
    customer_id text not null,
    status text not null,
    price_id text,
    period_ends_at timestamptz,
    cancel_at timestamptz,
    last_event_at timestamptz not null,
    updated_at timestamptz not null default now()
);

create index if not exists subscriptions_user on public.subscriptions (user_id);

-- Notification ids already handled, so a repeated delivery changes nothing. No personal data.
create table if not exists public.billing_events (
    event_id text primary key,
    event_type text not null,
    received_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;
alter table public.billing_events enable row level security;
