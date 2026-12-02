-- Home Hub banner preferences and private-user banner uploads.

alter table public.user_settings
  add column if not exists home_banner_url text,
  add column if not exists home_banner_color text not null default '#EFECE6';

update public.user_settings
  set home_banner_color = '#EFECE6'
  where home_banner_color is null
    or home_banner_color !~ '^#[0-9A-Fa-f]{6}$';

alter table public.user_settings
  drop constraint if exists user_settings_home_banner_color_check;
alter table public.user_settings
  add constraint user_settings_home_banner_color_check
  check (home_banner_color ~ '^#[0-9A-Fa-f]{6}$');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('home-banners', 'home-banners', true, 10485760, array['image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users read own home banners" on storage.objects;
drop policy if exists "Users upload own home banners" on storage.objects;
drop policy if exists "Users update own home banners" on storage.objects;
drop policy if exists "Users delete own home banners" on storage.objects;

create policy "Users read own home banners"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'home-banners'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users upload own home banners"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'home-banners'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users update own home banners"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'home-banners'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users delete own home banners"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'home-banners'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
