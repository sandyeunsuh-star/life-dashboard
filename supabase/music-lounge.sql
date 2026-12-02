-- The Music Lounge: personal vinyl archive and turntable queue.

create table if not exists public.music_vinyls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (length(btrim(title)) > 0),
  artist text not null check (length(btrim(artist)) > 0),
  status text not null default 'owned' check (status in ('owned', 'wishlist')),
  cover_url text,
  release_year integer check (release_year is null or release_year between 1 and 9999),
  genre text,
  styles text[] not null default '{}',
  master_release_code text,
  barcode text,
  purchase_date text,
  pressing_color text,
  rpm integer check (rpm is null or rpm in (33, 45, 78)),
  condition text,
  tracks text[] not null default '{}',
  favorite_tracks text[] not null default '{}',
  listening_notes text,
  moods text[] not null default '{}',
  is_spinning boolean not null default false,
  spin_count integer not null default 0 check (spin_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists music_vinyls_user_status_added_idx
  on public.music_vinyls (user_id, status, created_at desc);
create index if not exists music_vinyls_user_year_idx
  on public.music_vinyls (user_id, release_year desc);
create unique index if not exists music_vinyls_one_spinning_per_user_idx
  on public.music_vinyls (user_id)
  where is_spinning;

alter table public.music_vinyls enable row level security;
drop policy if exists "Users manage own music vinyls" on public.music_vinyls;
create policy "Users manage own music vinyls"
  on public.music_vinyls for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.set_music_vinyl_spinning(
  p_id uuid,
  p_increment_spin boolean default false
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));
  perform 1
    from public.music_vinyls
    where id = p_id and user_id = v_user_id and status = 'owned'
    for update;
  if not found then
    raise exception 'Owned record not found.';
  end if;

  update public.music_vinyls
    set is_spinning = false, updated_at = now()
    where user_id = v_user_id and is_spinning and id <> p_id;
  update public.music_vinyls
    set is_spinning = true,
        spin_count = spin_count + case when p_increment_spin then 1 else 0 end,
        updated_at = now()
    where id = p_id and user_id = v_user_id;

  return p_id;
end;
$$;

revoke all on function public.set_music_vinyl_spinning(uuid, boolean)
  from public, anon;
grant execute on function public.set_music_vinyl_spinning(uuid, boolean)
  to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vinyl-covers', 'vinyl-covers', true, 10485760, array['image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users read own vinyl covers" on storage.objects;
drop policy if exists "Users upload own vinyl covers" on storage.objects;
drop policy if exists "Users update own vinyl covers" on storage.objects;
drop policy if exists "Users delete own vinyl covers" on storage.objects;

create policy "Users read own vinyl covers"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'vinyl-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users upload own vinyl covers"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'vinyl-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users update own vinyl covers"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'vinyl-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users delete own vinyl covers"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'vinyl-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
