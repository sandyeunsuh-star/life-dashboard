-- Elsewhere, Here: 2027 world tour and scrapbook memories.

create table if not exists public.world_tour_months (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  year integer not null default 2027,
  month smallint not null check (month between 1 and 12),
  city text not null,
  country text not null,
  season text not null check (season in ('Winter', 'Spring', 'Summer', 'Autumn')),
  climate_note text not null default '',
  why_it_fits text not null default '',
  at_home_ritual text not null default '',
  outside_outing text not null default '',
  beauty_hair text not null default '',
  wardrobe_bag text not null default '',
  cultural_habit text not null default '',
  signature_dish text not null default '',
  dish_notes text not null default '',
  checklist jsonb not null default '[]'::jsonb,
  is_completed boolean not null default false,
  reflection_note text not null default '',
  dish_verdict text not null default '',
  outing_location text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint world_tour_months_user_year_month_unique unique (user_id, year, month)
);

create table if not exists public.world_tour_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  month_id uuid not null references public.world_tour_months (id) on delete cascade,
  title text not null default '',
  entry_date date not null default (timezone('utc', now()))::date,
  story text not null default '',
  photo_url text,
  tag text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists world_tour_memories_user_month_date_idx
  on public.world_tour_memories (user_id, month_id, entry_date desc);

create or replace function public.set_world_tour_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists world_tour_months_updated_at on public.world_tour_months;
create trigger world_tour_months_updated_at
  before update on public.world_tour_months
  for each row execute function public.set_world_tour_updated_at();

drop trigger if exists world_tour_memories_updated_at on public.world_tour_memories;
create trigger world_tour_memories_updated_at
  before update on public.world_tour_memories
  for each row execute function public.set_world_tour_updated_at();

alter table public.world_tour_months enable row level security;
alter table public.world_tour_memories enable row level security;

drop policy if exists "Users read own world tour months"
  on public.world_tour_months;
drop policy if exists "Users insert own world tour months"
  on public.world_tour_months;
drop policy if exists "Users update own world tour months"
  on public.world_tour_months;
drop policy if exists "Users delete own world tour months"
  on public.world_tour_months;

create policy "Users read own world tour months"
  on public.world_tour_months for select
  using (auth.uid() = user_id);
create policy "Users insert own world tour months"
  on public.world_tour_months for insert
  with check (auth.uid() = user_id);
create policy "Users update own world tour months"
  on public.world_tour_months for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "Users delete own world tour months"
  on public.world_tour_months for delete
  using (auth.uid() = user_id);

drop policy if exists "Users read own world tour memories"
  on public.world_tour_memories;
drop policy if exists "Users insert own world tour memories"
  on public.world_tour_memories;
drop policy if exists "Users update own world tour memories"
  on public.world_tour_memories;
drop policy if exists "Users delete own world tour memories"
  on public.world_tour_memories;

create policy "Users read own world tour memories"
  on public.world_tour_memories for select
  using (auth.uid() = user_id);
create policy "Users insert own world tour memories"
  on public.world_tour_memories for insert
  with check (auth.uid() = user_id);
create policy "Users update own world tour memories"
  on public.world_tour_memories for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "Users delete own world tour memories"
  on public.world_tour_memories for delete
  using (auth.uid() = user_id);

grant select, insert, update, delete on table public.world_tour_months to authenticated;
grant select, insert, update, delete on table public.world_tour_memories to authenticated;

notify pgrst, 'reload schema';
