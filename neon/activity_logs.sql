-- Activity I log by hand from the Telegram bot with /did: personal goals, and work that
-- never shows up on public GitHub (client, freelance, private software).
-- `day` is the day it happened, so past work can be backfilled; created_at is when it was logged.

create table if not exists public.activity_logs (
  id bigserial primary key,
  kind text not null check (kind in ('goal', 'client', 'freelance', 'software')),
  note text not null,
  day date not null,
  created_at timestamptz not null default now()
);

create index if not exists activity_logs_day_idx on public.activity_logs (day desc);
