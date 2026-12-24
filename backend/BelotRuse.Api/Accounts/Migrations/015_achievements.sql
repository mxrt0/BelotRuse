-- Each signed-in player's progress towards an achievement (AchievementRules in Accounts/Achievements.cs).
-- A row with earned_at is final. No row means nothing counted yet.
create table if not exists public.achievements (
    user_id uuid not null references auth.users (id) on delete cascade,
    id text not null,
    progress integer not null default 0,
    earned_at timestamptz,
    primary key (user_id, id)
);

alter table public.achievements enable row level security;

-- Games and cups from before achievements existed count, with the date they would have been earned.
-- Capots, doubled deals, closed talons, big poker hands and winning streaks were never saved, so those start from zero.
with played as (
    select p.user_id, m.game, m.has_bots, p.place = 1 as won, m.finished_at as finished, m.id as match_id,
        (select min(score::int) from jsonb_array_elements_text(
            case when jsonb_typeof(m.summary -> 'scores') = 'array' then m.summary -> 'scores' else '[]'::jsonb end) score) as lowest,
        (select count(*) from public.match_players o where o.match_id = m.id) as seats
    from public.match_players p join public.matches m on m.id = p.match_id
    where p.user_id is not null
), counted as (
    select user_id, goal.id, goal.target, finished, match_id from played cross join lateral (values
        ('first-game', 1, true),
        ('first-win', 1, won and not has_bots),
        ('regular', 100, not has_bots),
        ('belote-10', 10, game = 'belote' and won and not has_bots),
        ('belote-100', 100, game = 'belote' and won and not has_bots),
        ('belote-rout', 1, game = 'belote' and won and not has_bots and lowest < 50),
        ('poker-1', 1, game = 'poker' and won and not has_bots),
        ('poker-10', 10, game = 'poker' and won and not has_bots),
        ('poker-table', 1, game = 'poker' and won and not has_bots and seats >= 6),
        ('santase-10', 10, game = 'santase' and won and not has_bots),
        ('santase-50', 50, game = 'santase' and won and not has_bots),
        ('santase-shutout', 1, game = 'santase' and won and not has_bots and lowest = 0)
    ) as goal (id, target, counts)
    where goal.counts
    union all
    select user_id, 'cup', 1, awarded_at, 0 from public.cup_awards
    union all
    select user_id, 'cup-winner', 1, awarded_at, 0 from public.cup_awards where place = 1
), numbered as (
    select user_id, id, target, finished, row_number() over (partition by user_id, id order by finished, match_id) as n from counted
)
insert into public.achievements (user_id, id, progress, earned_at)
select user_id, id, least(count(*), target)::int, min(finished) filter (where n = target)
from numbered group by user_id, id, target
on conflict (user_id, id) do nothing;
