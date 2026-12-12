-- Profile photos: one small square image per player, served by the API at /api/avatars/{user_id}.
create table if not exists public.avatars (
    user_id uuid primary key references auth.users (id) on delete cascade,
    image bytea not null check (octet_length(image) <= 262144),
    content_type text not null check (content_type in ('image/webp', 'image/jpeg', 'image/png')),
    updated_at timestamptz not null default now()
);

alter table public.avatars enable row level security;
