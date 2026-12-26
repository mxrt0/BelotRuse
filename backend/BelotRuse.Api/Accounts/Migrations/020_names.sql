-- When the player last changed their name (NameRules.ChangeDays between changes). Null: never, so they may at any time.
alter table public.profiles add column if not exists name_changed_at timestamptz;

-- Names become 3 to 16 characters and unique without regard to case. Existing ones are adjusted: longer names are cut,
-- and where two players share one, the older account keeps it and the newer gets a number.
do $$
declare
    player record;
    base text;
    candidate text;
    number int;
begin
    for player in select user_id, display_name, created_at from public.profiles order by created_at, user_id loop
        base := btrim(regexp_replace(player.display_name, '\s+', ' ', 'g'));
        if base = '' then
            if player.display_name <> '' then update public.profiles set display_name = '' where user_id = player.user_id; end if;
            continue;
        end if;
        base := rtrim(left(base, 16));
        candidate := base;
        number := 1;
        while char_length(candidate) < 3 or exists (
            select 1 from public.profiles other
            where other.user_id <> player.user_id and lower(other.display_name) = lower(candidate)
              and (number > 1 or (other.created_at, other.user_id) < (player.created_at, player.user_id)))
        loop
            number := number + 1;
            candidate := rtrim(left(base, 15 - char_length(number::text))) || ' ' || number;
        end loop;
        if candidate <> player.display_name then
            update public.profiles set display_name = candidate where user_id = player.user_id;
        end if;
    end loop;
end $$;

create unique index if not exists profiles_display_name on public.profiles (lower(display_name)) where display_name <> '';
