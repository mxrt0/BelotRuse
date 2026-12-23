-- When a subscription's paid time began and ended, so cup prize days are only put off while it really ran.
alter table public.subscriptions add column if not exists started_at timestamptz;
alter table public.subscriptions add column if not exists ended_at timestamptz;
