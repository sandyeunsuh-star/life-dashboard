-- Add the post-fix photo field to existing Home Lab installations.
alter table public.home_lab_items
  add column if not exists after_image_url text;
