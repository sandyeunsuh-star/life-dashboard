-- Highlights, Good Things, December Magic reflections + tradition year scope

-- ---------------------------------------------------------------------------
-- December Magic: per-year traditions + closing reflections
-- ---------------------------------------------------------------------------

alter table public.december_magic_traditions
  add column if not exists year integer not null default 2026;

create index if not exists december_magic_traditions_user_year_created_idx
  on public.december_magic_traditions (user_id, year, created_at);

create table if not exists public.december_magic_reflections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  year integer not null,
  repeat_traditions jsonb not null default '[]'::jsonb,
  favorite_bake_drink text,
  favorite_scent text,
  favorite_watch text,
  coziest_moment text,
  closing_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint december_magic_reflections_user_year_unique unique (user_id, year)
);

create index if not exists december_magic_reflections_user_year_idx
  on public.december_magic_reflections (user_id, year desc);

alter table public.december_magic_reflections enable row level security;

drop policy if exists "Users read own December Magic reflections"
  on public.december_magic_reflections;
drop policy if exists "Users insert own December Magic reflections"
  on public.december_magic_reflections;
drop policy if exists "Users update own December Magic reflections"
  on public.december_magic_reflections;
drop policy if exists "Users delete own December Magic reflections"
  on public.december_magic_reflections;

create policy "Users read own December Magic reflections"
  on public.december_magic_reflections for select
  using (auth.uid() = user_id);
create policy "Users insert own December Magic reflections"
  on public.december_magic_reflections for insert
  with check (auth.uid() = user_id);
create policy "Users update own December Magic reflections"
  on public.december_magic_reflections for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users delete own December Magic reflections"
  on public.december_magic_reflections for delete
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.december_magic_reflections to authenticated;

-- ---------------------------------------------------------------------------
-- Highlights editions
-- ---------------------------------------------------------------------------

create table if not exists public.life_highlight_editions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  edition_kind text not null
    check (edition_kind in ('year_in_review', 'month')),
  edition_number integer not null default 1,
  year integer not null,
  month smallint check (month is null or month between 1 and 12),
  title text not null,
  mood_headline text,
  hero_photo_url text,
  hero_note text,
  reflection_prompts jsonb not null default '[]'::jsonb,
  is_sealed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint life_highlight_editions_year_month_chk check (
    (edition_kind = 'year_in_review' and month is null)
    or (edition_kind = 'month' and month is not null)
  )
);

create unique index if not exists life_highlight_editions_user_year_review_unique
  on public.life_highlight_editions (user_id, year)
  where edition_kind = 'year_in_review';

create unique index if not exists life_highlight_editions_user_month_unique
  on public.life_highlight_editions (user_id, year, month)
  where edition_kind = 'month';

create index if not exists life_highlight_editions_user_updated_idx
  on public.life_highlight_editions (user_id, updated_at desc);

alter table public.life_highlight_editions enable row level security;

drop policy if exists "Users read own highlight editions"
  on public.life_highlight_editions;
drop policy if exists "Users insert own highlight editions"
  on public.life_highlight_editions;
drop policy if exists "Users update own highlight editions"
  on public.life_highlight_editions;
drop policy if exists "Users delete own highlight editions"
  on public.life_highlight_editions;

create policy "Users read own highlight editions"
  on public.life_highlight_editions for select using (auth.uid() = user_id);
create policy "Users insert own highlight editions"
  on public.life_highlight_editions for insert with check (auth.uid() = user_id);
create policy "Users update own highlight editions"
  on public.life_highlight_editions for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users delete own highlight editions"
  on public.life_highlight_editions for delete using (auth.uid() = user_id);

grant select, insert, update, delete on public.life_highlight_editions to authenticated;

create table if not exists public.life_highlight_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  edition_id uuid not null references public.life_highlight_editions (id) on delete cascade,
  title text not null,
  moment_date date,
  story text not null default '',
  photo_url text,
  tags text[] not null default '{}',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists life_highlight_items_edition_sort_idx
  on public.life_highlight_items (edition_id, sort_order, created_at);

alter table public.life_highlight_items enable row level security;

drop policy if exists "Users read own highlight items"
  on public.life_highlight_items;
drop policy if exists "Users insert own highlight items"
  on public.life_highlight_items;
drop policy if exists "Users update own highlight items"
  on public.life_highlight_items;
drop policy if exists "Users delete own highlight items"
  on public.life_highlight_items;

create policy "Users read own highlight items"
  on public.life_highlight_items for select using (auth.uid() = user_id);
create policy "Users insert own highlight items"
  on public.life_highlight_items for insert with check (auth.uid() = user_id);
create policy "Users update own highlight items"
  on public.life_highlight_items for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users delete own highlight items"
  on public.life_highlight_items for delete using (auth.uid() = user_id);

grant select, insert, update, delete on public.life_highlight_items to authenticated;

create table if not exists public.life_release_keep_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  edition_id uuid not null references public.life_highlight_editions (id) on delete cascade,
  kind text not null check (kind in ('release', 'keep')),
  body text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists life_release_keep_items_edition_kind_idx
  on public.life_release_keep_items (edition_id, kind, sort_order);

alter table public.life_release_keep_items enable row level security;

drop policy if exists "Users read own release keep items"
  on public.life_release_keep_items;
drop policy if exists "Users insert own release keep items"
  on public.life_release_keep_items;
drop policy if exists "Users update own release keep items"
  on public.life_release_keep_items;
drop policy if exists "Users delete own release keep items"
  on public.life_release_keep_items;

create policy "Users read own release keep items"
  on public.life_release_keep_items for select using (auth.uid() = user_id);
create policy "Users insert own release keep items"
  on public.life_release_keep_items for insert with check (auth.uid() = user_id);
create policy "Users update own release keep items"
  on public.life_release_keep_items for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users delete own release keep items"
  on public.life_release_keep_items for delete using (auth.uid() = user_id);

grant select, insert, update, delete on public.life_release_keep_items to authenticated;

-- Reuse life-memory-images bucket (policies from pinned-nav-memories.sql)

-- ---------------------------------------------------------------------------
-- Good Things journal
-- ---------------------------------------------------------------------------

create table if not exists public.life_good_things (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  story text not null default '',
  category text,
  happened_on date not null default (timezone('utc', now()))::date,
  is_favorite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists life_good_things_user_happened_idx
  on public.life_good_things (user_id, happened_on desc, created_at desc);

create index if not exists life_good_things_user_favorite_idx
  on public.life_good_things (user_id, is_favorite)
  where is_favorite;

alter table public.life_good_things enable row level security;

drop policy if exists "Users read own good things"
  on public.life_good_things;
drop policy if exists "Users insert own good things"
  on public.life_good_things;
drop policy if exists "Users update own good things"
  on public.life_good_things;
drop policy if exists "Users delete own good things"
  on public.life_good_things;

create policy "Users read own good things"
  on public.life_good_things for select using (auth.uid() = user_id);
create policy "Users insert own good things"
  on public.life_good_things for insert with check (auth.uid() = user_id);
create policy "Users update own good things"
  on public.life_good_things for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users delete own good things"
  on public.life_good_things for delete using (auth.uid() = user_id);

grant select, insert, update, delete on public.life_good_things to authenticated;

notify pgrst, 'reload schema';