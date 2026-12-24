-- A signed-in player's progress on each day's challenge (ChallengeRules in Accounts/Challenges.cs). The day is the
-- date in Sofia when the game finished. A row with completed_at is final; streaks are worked out from those rows.
create table if not exists public.daily_challenges (
    user_id uuid not null references auth.users (id) on delete cascade,
    day date not null,
    challenge text not null,
    progress integer not null default 0,
    completed_at timestamptz,
    primary key (user_id, day)
);

alter table public.daily_challenges enable row level security;
