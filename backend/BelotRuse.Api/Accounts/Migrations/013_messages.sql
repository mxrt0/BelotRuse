-- Messages between friends. Kept 30 days (MessageCleanup deletes older rows); deleting either account
-- removes them. Only the API reads them, as with every other table here.
create table if not exists public.direct_messages (
    id bigint generated always as identity primary key,
    sender_id uuid not null references auth.users (id) on delete cascade,
    recipient_id uuid not null references auth.users (id) on delete cascade,
    body text not null check (char_length(body) between 1 and 500),
    sent_at timestamptz not null default now(),
    read_at timestamptz,
    check (sender_id <> recipient_id)
);

create index if not exists direct_messages_sender on public.direct_messages (sender_id, recipient_id, id desc);
create index if not exists direct_messages_recipient on public.direct_messages (recipient_id, sender_id, id desc);
create index if not exists direct_messages_unread on public.direct_messages (recipient_id) where read_at is null;
create index if not exists direct_messages_sent_at on public.direct_messages (sent_at);

alter table public.direct_messages enable row level security;
