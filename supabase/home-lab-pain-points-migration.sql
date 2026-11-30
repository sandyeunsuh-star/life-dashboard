-- Add Pain Points to existing Home Lab records.
alter table public.home_lab_items
  add column if not exists pain_points text;
