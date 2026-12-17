-- Drinks: what the homepage's "While Drinking to:" card shows.
-- One row per cup, logged from the Telegram bot with /drink <name>.

create table if not exists public.drinks (
  id bigserial primary key,
  name text not null,
  created_at timestamptz not null default now()
);

create index if not exists drinks_created_at_idx on public.drinks (created_at desc);
