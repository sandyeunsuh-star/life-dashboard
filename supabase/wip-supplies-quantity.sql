-- Apply after supabase/wip-bench.sql, supabase/wip-currents-inventory.sql, and supabase/inventory.sql.

alter table public.wip_projects
  add column if not exists craft_source text
    check (craft_source is null or craft_source in ('knitting_nook', 'sewing_corner')),
  add column if not exists craft_source_id uuid;

create unique index if not exists wip_projects_craft_source_uidx
  on public.wip_projects (user_id, craft_source, craft_source_id)
  where craft_source is not null and craft_source_id is not null;

create table if not exists public.wip_project_supplies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  wip_project_id uuid not null references public.wip_projects (id) on delete cascade,
  inventory_item_id uuid not null references public.inventory_items (id) on delete cascade,
  quantity_used integer not null default 1 check (quantity_used > 0),
  deducted_from_inventory boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (wip_project_id, inventory_item_id)
);

create index if not exists wip_project_supplies_project_idx
  on public.wip_project_supplies (wip_project_id);
create index if not exists wip_project_supplies_inventory_idx
  on public.wip_project_supplies (inventory_item_id);

alter table public.wip_project_supplies enable row level security;
drop policy if exists "Users manage own WIP project supplies" on public.wip_project_supplies;
create policy "Users manage own WIP project supplies"
  on public.wip_project_supplies for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

insert into public.wip_project_supplies (user_id, wip_project_id, inventory_item_id, quantity_used)
select
  p.user_id,
  p.id,
  item_id,
  1
from public.wip_projects p
cross join lateral unnest(p.linked_inventory_ids) as item_id
where coalesce(array_length(p.linked_inventory_ids, 1), 0) > 0
on conflict (wip_project_id, inventory_item_id) do nothing;

create or replace function public.deduct_wip_supply_from_stash(
  p_supply_id uuid,
  p_keep_scraps boolean default false,
  p_scrap_note text default null
)
returns public.wip_project_supplies
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_supply public.wip_project_supplies;
  v_item public.inventory_items;
  v_new_qty integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_supply
    from public.wip_project_supplies
    where id = p_supply_id and user_id = v_user_id
    for update;
  if not found then
    raise exception 'WIP supply link not found.';
  end if;
  if v_supply.deducted_from_inventory then
    raise exception 'This supply was already deducted from stash.';
  end if;

  select * into v_item
    from public.inventory_items
    where id = v_supply.inventory_item_id and user_id = v_user_id
    for update;
  if not found then
    raise exception 'Inventory item not found.';
  end if;

  v_new_qty := greatest(coalesce(v_item.quantity, 0) - v_supply.quantity_used, 0);

  update public.inventory_items
    set quantity = v_new_qty,
        has_scraps = case
          when p_keep_scraps then true
          else has_scraps
        end,
        scrap_note = case
          when p_keep_scraps and coalesce(length(btrim(p_scrap_note)), 0) > 0
            then btrim(p_scrap_note)
          when p_keep_scraps and v_item.scrap_note is not null
            then v_item.scrap_note
          else scrap_note
        end,
        updated_at = now()
    where id = v_item.id;

  update public.wip_project_supplies
    set deducted_from_inventory = true,
        updated_at = now()
    where id = v_supply.id
    returning * into v_supply;

  return v_supply;
end;
$$;

revoke all on function public.deduct_wip_supply_from_stash(uuid, boolean, text)
  from public, anon;
grant execute on function public.deduct_wip_supply_from_stash(uuid, boolean, text)
  to authenticated;