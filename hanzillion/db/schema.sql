-- Hanzillion player data, in the Neon database at HANZILLION_DATABASE_URL.
-- Nothing personal is kept: no accounts, names, emails or IP addresses.

-- one row per finished dig; total is re-scored on the server
create table if not exists hanzillion_plays (
  id bigserial primary key,
  day date not null,
  total smallint not null check (total between 0 and 700),
  tiers smallint[] not null,
  created_at timestamptz not null default now()
);
create index if not exists hanzillion_plays_day on hanzillion_plays (day);

-- how many players gave each listed answer: the "N players chose this" counts,
-- and what re-weights rarity for future days
create table if not exists hanzillion_answers (
  day date not null,
  q smallint not null,
  answer text not null,
  tier smallint not null,
  n integer not null default 0,
  primary key (day, q, answer)
);

-- tries that weren't on the list: the review queue for growing the lists
create table if not exists hanzillion_misses (
  day date not null,
  q smallint not null,
  answer text not null,
  n integer not null default 0,
  primary key (day, q, answer)
);
