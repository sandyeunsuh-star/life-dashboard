-- Pinned top-nav links + Memories journal (run in Supabase SQL Editor)

alter table public.user_settings
  add column if not exists pinned_nav_hrefs jsonb not null default '[]'::jsonb;

create table if not exists public.life_memory_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  color_token text not null default 'stone',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint life_memory_tags_user_name_unique unique (user_id, name)
);

create index if not exists life_memory_tags_user_idx
  on public.life_memory_tags (user_id, name);

alter table public.life_memory_tags enable row level security;

create policy "Users read own memory tags"
  on public.life_memory_tags for select
  using (auth.uid() = user_id);
create policy "Users insert own memory tags"
  on public.life_memory_tags for insert
  with check (auth.uid() = user_id);
create policy "Users update own memory tags"
  on public.life_memory_tags for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "Users delete own memory tags"
  on public.life_memory_tags for delete
  using (auth.uid() = user_id);

create table if not exists public.life_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  era_label text,
  memory_date date,
  story text,
  photo_url text,
  is_favorite boolean not null default false,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists life_memories_user_updated_idx
  on public.life_memories (user_id, updated_at desc);

create index if not exists life_memories_user_favorite_idx
  on public.life_memories (user_id, is_favorite)
  where is_favorite;

alter table public.life_memories enable row level security;

create policy "Users read own memories"
  on public.life_memories for select using (auth.uid() = user_id);
create policy "Users insert own memories"
  on public.life_memories for insert with check (auth.uid() = user_id);
create policy "Users update own memories"
  on public.life_memories for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users delete own memories"
  on public.life_memories for delete using (auth.uid() = user_id);

insert into storage.buckets (id, name, public)
values ('life-memory-images', 'life-memory-images', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "Users read own life memory images" on storage.objects;
drop policy if exists "Users upload own life memory images" on storage.objects;
drop policy if exists "Users update own life memory images" on storage.objects;
drop policy if exists "Users delete own life memory images" on storage.objects;

create policy "Users read own life memory images"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'life-memory-images'
    and (storage.foldername (name))[1] = auth.uid()::text
  );

create policy "Users upload own life memory images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'life-memory-images'
    and (storage.foldername (name))[1] = auth.uid()::text
  );

create policy "Users update own life memory images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'life-memory-images'
    and (storage.foldername (name))[1] = auth.uid()::text
  );

create policy "Users delete own life memory images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'life-memory-images'
    and (storage.foldername (name))[1] = auth.uid()::text
  );