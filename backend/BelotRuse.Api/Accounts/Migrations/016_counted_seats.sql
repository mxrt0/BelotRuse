-- Whether each seat's result counts toward win rates and rankings. Until now that was decided for the whole game (has_bots).
-- Someone who leaves takes a loss; the players who stayed keep a win, while a loss with a bot in the empty seat doesn't count.
alter table public.match_players add column if not exists counted boolean not null default true;
alter table public.match_players add column if not exists left_early boolean not null default false;

update public.match_players p set counted = false
from public.matches m
where m.id = p.match_id and m.has_bots and p.counted;
