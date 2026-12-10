alter table public.inventory_items
  add column if not exists color_hex text;