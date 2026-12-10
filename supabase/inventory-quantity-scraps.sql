-- Apply after supabase/inventory.sql (safe to re-run).

alter table public.inventory_items
  add column if not exists quantity integer not null default 1,
  add column if not exists has_scraps boolean not null default false,
  add column if not exists scrap_note text;

update public.inventory_items
set quantity = 0,
    has_scraps = false,
    scrap_note = null
where status = 'wishlist';

update public.inventory_items
set quantity = greatest(quantity, 1)
where status = 'owned'
  and quantity < 1
  and has_scraps = false;