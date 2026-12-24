-- The address of a player's public page: random, so the account id stays on the server. Existing players get one here.
alter table public.profiles add column if not exists public_id uuid not null default gen_random_uuid();
create unique index if not exists profiles_public_id on public.profiles (public_id);

-- Who may open the page (ProfileRules.Visibilities). Null: never chosen, which means every signed-in player; the site
-- then shows a note about it once.
alter table public.profiles add column if not exists visibility text
    check (visibility in ('players', 'friends', 'nobody'));
