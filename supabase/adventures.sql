-- Seoul Subway Platform Roulette photobook

create table if not exists public.adventures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'visited'
    check (status in ('visited', 'upcoming')),
  station_name text not null,
  hangul text,
  subway_line text not null,
  subway_lines jsonb not null default '[]'::jsonb,
  line_color text not null,
  visit_date date,
  favorite_find text,
  field_notes text,
  drive_url text,
  photo_urls text[] not null default '{}',
  photo_captions text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists adventures_user_visit_idx
  on public.adventures (user_id, visit_date desc, created_at desc);

alter table public.adventures enable row level security;

create policy "Users read own adventures"
  on public.adventures for select using (auth.uid() = user_id);
create policy "Users insert own adventures"
  on public.adventures for insert with check (auth.uid() = user_id);
create policy "Users update own adventures"
  on public.adventures for update using (auth.uid() = user_id);
create policy "Users delete own adventures"
  on public.adventures for delete using (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('adventure-images', 'adventure-images', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true;

create policy "Users read adventure images"
  on storage.objects for select to authenticated
  using (bucket_id = 'adventure-images');

create policy "Users upload own adventure images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'adventure-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users update own adventure images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'adventure-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users delete own adventure images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'adventure-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
