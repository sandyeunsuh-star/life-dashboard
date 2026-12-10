create table if not exists public.wip_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (length(btrim(title)) > 0),
  category text not null check (length(btrim(category)) > 0),
  status text not null default 'active'
    check (status in ('active', 'paused', 'idea', 'finished')),
  next_step text,
  steps jsonb not null default '[]'::jsonb,
  tutorial_links jsonb not null default '[]'::jsonb,
  supplies_needed text,
  craft_source text check (craft_source is null or craft_source in ('knitting_nook', 'sewing_corner')),
  craft_source_id uuid,
  notes text,
  reflection_notes text,
  image_url text,
  finished_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists wip_projects_user_status_updated_idx
  on public.wip_projects (user_id, status, updated_at desc);
create index if not exists wip_projects_user_finished_idx
  on public.wip_projects (user_id, finished_at desc, updated_at desc)
  where status = 'finished';

alter table public.wip_projects enable row level security;
drop policy if exists "Users manage own WIP projects" on public.wip_projects;
create policy "Users manage own WIP projects"
  on public.wip_projects for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wip-bench-images', 'wip-bench-images', true, 10485760, array['image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users read own WIP bench images" on storage.objects;
drop policy if exists "Users upload own WIP bench images" on storage.objects;
drop policy if exists "Users update own WIP bench images" on storage.objects;
drop policy if exists "Users delete own WIP bench images" on storage.objects;

create policy "Users read own WIP bench images"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'wip-bench-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users upload own WIP bench images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'wip-bench-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users update own WIP bench images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'wip-bench-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users delete own WIP bench images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'wip-bench-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
