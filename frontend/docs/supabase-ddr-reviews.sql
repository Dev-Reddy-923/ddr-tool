create table if not exists public.ddr_reviews (
  id uuid primary key,
  region text not null,
  week text not null,
  total_entries integer not null,
  flags jsonb not null default '[]'::jsonb,
  station_observations jsonb not null default '{}'::jsonb,
  common_patterns jsonb not null default '[]'::jsonb,
  generated_email text not null default '',
  timestamp timestamptz not null default now()
);

create index if not exists ddr_reviews_timestamp_idx
  on public.ddr_reviews (timestamp desc);

create index if not exists ddr_reviews_id_idx
  on public.ddr_reviews (id);

