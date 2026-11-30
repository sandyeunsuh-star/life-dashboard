-- Compatibility aliases for Gratitude photo/glimmer storage.
alter table public.gratitude_entries
  add column if not exists favorite_image_url text,
  add column if not exists glimmers jsonb;

update public.gratitude_entries
set favorite_image_url = coalesce(favorite_image_url, favorite_photo_url)
where favorite_image_url is null and favorite_photo_url is not null;
