-- December Magic traditions, daily stories, and their photo bucket.

create table if not exists public.december_magic_traditions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  idea text not null,
  details text,
  is_done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.december_magic_traditions
  add column if not exists details text;

create index if not exists december_magic_traditions_user_created_idx
  on public.december_magic_traditions (user_id, created_at);

alter table public.december_magic_traditions enable row level security;

drop policy if exists "Users read own December Magic traditions"
  on public.december_magic_traditions;
drop policy if exists "Users insert own December Magic traditions"
  on public.december_magic_traditions;
drop policy if exists "Users update own December Magic traditions"
  on public.december_magic_traditions;
drop policy if exists "Users delete own December Magic traditions"
  on public.december_magic_traditions;

create policy "Users read own December Magic traditions"
  on public.december_magic_traditions for select using (auth.uid() = user_id);
create policy "Users insert own December Magic traditions"
  on public.december_magic_traditions for insert with check (auth.uid() = user_id);
create policy "Users update own December Magic traditions"
  on public.december_magic_traditions for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users delete own December Magic traditions"
  on public.december_magic_traditions for delete using (auth.uid() = user_id);

create table if not exists public.december_magic_movies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  year integer not null,
  title text not null,
  note text,
  poster_url text,
  is_watched boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.december_magic_movies
  add column if not exists poster_url text;

create index if not exists december_magic_movies_user_year_created_idx
  on public.december_magic_movies (user_id, year, created_at desc);

alter table public.december_magic_movies enable row level security;

drop policy if exists "Users read own December Magic movies"
  on public.december_magic_movies;
drop policy if exists "Users insert own December Magic movies"
  on public.december_magic_movies;
drop policy if exists "Users update own December Magic movies"
  on public.december_magic_movies;
drop policy if exists "Users delete own December Magic movies"
  on public.december_magic_movies;

create policy "Users read own December Magic movies"
  on public.december_magic_movies for select
  using (auth.uid() = user_id);
create policy "Users insert own December Magic movies"
  on public.december_magic_movies for insert
  with check (auth.uid() = user_id);
create policy "Users update own December Magic movies"
  on public.december_magic_movies for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users delete own December Magic movies"
  on public.december_magic_movies for delete
  using (auth.uid() = user_id);

create table if not exists public.december_magic_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  year integer not null,
  day_number smallint not null check (day_number between 1 and 25),
  entry_date date not null,
  story_headline text,
  story_text text,
  photos jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint december_magic_entries_user_year_day_unique
    unique (user_id, year, day_number),
  constraint december_magic_entries_user_id_entry_date_key
    unique (user_id, entry_date)
);

alter table public.december_magic_entries
  add column if not exists entry_date date;

update public.december_magic_entries
set entry_date = make_date(year, 12, day_number)
where entry_date is null;

alter table public.december_magic_entries
  alter column entry_date set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'december_magic_entries_user_id_entry_date_key'
      and conrelid = 'public.december_magic_entries'::regclass
  ) then
    alter table public.december_magic_entries
      add constraint december_magic_entries_user_id_entry_date_key
      unique (user_id, entry_date);
  end if;
end;
$$;

create index if not exists december_magic_entries_user_year_day_idx
  on public.december_magic_entries (user_id, year, day_number);

alter table public.december_magic_entries enable row level security;

drop policy if exists "Users read own December Magic entries"
  on public.december_magic_entries;
drop policy if exists "Users insert own December Magic entries"
  on public.december_magic_entries;
drop policy if exists "Users update own December Magic entries"
  on public.december_magic_entries;
drop policy if exists "Users delete own December Magic entries"
  on public.december_magic_entries;

create policy "Users read own December Magic entries"
  on public.december_magic_entries for select using (auth.uid() = user_id);
create policy "Users insert own December Magic entries"
  on public.december_magic_entries for insert with check (auth.uid() = user_id);
create policy "Users update own December Magic entries"
  on public.december_magic_entries for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users delete own December Magic entries"
  on public.december_magic_entries for delete using (auth.uid() = user_id);

insert into storage.buckets (id, name, public)
values ('december-magic-images', 'december-magic-images', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "Users upload own December Magic images" on storage.objects;
drop policy if exists "Users read own December Magic images" on storage.objects;
drop policy if exists "Users update own December Magic images" on storage.objects;
drop policy if exists "Users delete own December Magic images" on storage.objects;

create policy "Users read own December Magic images"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'december-magic-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users upload own December Magic images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'december-magic-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users update own December Magic images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'december-magic-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users delete own December Magic images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'december-magic-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
