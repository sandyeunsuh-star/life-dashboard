create table if not exists public.watch_list_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  media_type text not null check (media_type in ('tv', 'movie')),
  status text not null default 'up_next'
    check (status in ('watching', 'up_next', 'watched', 'dropped')),
  platform text,
  season_episode text,
  rating integer check (rating is null or rating between 1 and 5),
  poster_url text,
  poster_path text,
  recommended_by text,
  notes text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists watch_list_items_user_status_idx
  on public.watch_list_items (user_id, status, updated_at desc);

alter table public.watch_list_items enable row level security;

drop policy if exists "Users manage own watch list items"
  on public.watch_list_items;
create policy "Users manage own watch list items"
  on public.watch_list_items for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'watch-list-posters',
  'watch-list-posters',
  true,
  10485760,
  array['image/webp']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 10485760,
      allowed_mime_types = array['image/webp'];

drop policy if exists "Users read watch list posters" on storage.objects;
create policy "Users read watch list posters"
  on storage.objects for select to authenticated
  using (bucket_id = 'watch-list-posters');

drop policy if exists "Users upload own watch list posters" on storage.objects;
create policy "Users upload own watch list posters"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'watch-list-posters'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users update own watch list posters" on storage.objects;
create policy "Users update own watch list posters"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'watch-list-posters'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users delete own watch list posters" on storage.objects;
create policy "Users delete own watch list posters"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'watch-list-posters'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
