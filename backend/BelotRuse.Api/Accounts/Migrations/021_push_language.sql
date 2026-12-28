-- The language each device's notifications are written in; devices from before the English site stay Bulgarian.
alter table public.push_subscriptions
    add column if not exists language text not null default 'bg' check (language in ('bg', 'en'));
