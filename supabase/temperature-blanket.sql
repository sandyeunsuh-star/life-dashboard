-- Temperature Blanket 2027 color bands and daily temperature rows.

create table if not exists public.temperature_blanket_bands (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  min_temp_f numeric,
  max_temp_f numeric,
  yarn_name text not null,
  hex_color text not null check (hex_color ~ '^#[0-9A-Fa-f]{6}$'),
  brand text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (min_temp_f is null or max_temp_f is null or min_temp_f <= max_temp_f)
);

create index if not exists temperature_blanket_bands_user_order_idx
  on public.temperature_blanket_bands (user_id, sort_order, created_at);

alter table public.temperature_blanket_bands enable row level security;

drop policy if exists "Users read own temperature blanket bands"
  on public.temperature_blanket_bands;
create policy "Users read own temperature blanket bands"
  on public.temperature_blanket_bands for select
  using (auth.uid() = user_id);

drop policy if exists "Users insert own temperature blanket bands"
  on public.temperature_blanket_bands;
create policy "Users insert own temperature blanket bands"
  on public.temperature_blanket_bands for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users update own temperature blanket bands"
  on public.temperature_blanket_bands;
create policy "Users update own temperature blanket bands"
  on public.temperature_blanket_bands for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own temperature blanket bands"
  on public.temperature_blanket_bands;
create policy "Users delete own temperature blanket bands"
  on public.temperature_blanket_bands for delete
  using (auth.uid() = user_id);

create table if not exists public.temperature_blanket_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  day_date date not null check (
    day_date >= date '2027-01-01' and day_date <= date '2027-12-31'
  ),
  temp_f numeric not null,
  temp_c numeric not null,
  is_knitted boolean not null default false,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, day_date)
);

create index if not exists temperature_blanket_days_user_date_idx
  on public.temperature_blanket_days (user_id, day_date);

alter table public.temperature_blanket_days enable row level security;

drop policy if exists "Users read own temperature blanket days"
  on public.temperature_blanket_days;
create policy "Users read own temperature blanket days"
  on public.temperature_blanket_days for select
  using (auth.uid() = user_id);

drop policy if exists "Users insert own temperature blanket days"
  on public.temperature_blanket_days;
create policy "Users insert own temperature blanket days"
  on public.temperature_blanket_days for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users update own temperature blanket days"
  on public.temperature_blanket_days;
create policy "Users update own temperature blanket days"
  on public.temperature_blanket_days for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own temperature blanket days"
  on public.temperature_blanket_days;
create policy "Users delete own temperature blanket days"
  on public.temperature_blanket_days for delete
  using (auth.uid() = user_id);
