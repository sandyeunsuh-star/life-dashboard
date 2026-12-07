-- Apply after supabase/wip-bench.sql and supabase/inventory.sql.

alter table public.wip_projects
  add column if not exists reference_images jsonb not null default '[]'::jsonb;

alter table public.wip_projects
  add column if not exists linked_inventory_ids uuid[] not null default '{}',
  add column if not exists is_featured_in_currents boolean not null default false;

create unique index if not exists wip_projects_one_currents_featured_per_user_idx
  on public.wip_projects (user_id)
  where is_featured_in_currents;

create or replace function public.set_wip_project_featured_in_currents(
  p_project_id uuid,
  p_is_featured boolean
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_status text;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));
  select status into v_status
    from public.wip_projects
    where id = p_project_id and user_id = v_user_id
    for update;
  if not found then
    raise exception 'WIP project not found.';
  end if;
  if p_is_featured and v_status <> 'active' then
    raise exception 'Only active WIP projects can be featured in Currents.';
  end if;

  if p_is_featured then
    update public.wip_projects
      set is_featured_in_currents = false, updated_at = now()
      where user_id = v_user_id
        and is_featured_in_currents
        and id <> p_project_id;
  end if;
  update public.wip_projects
    set is_featured_in_currents = p_is_featured, updated_at = now()
    where id = p_project_id and user_id = v_user_id;

  return p_project_id;
end;
$$;

create or replace function public.save_currents_featured_wip(
  p_project_id uuid,
  p_title text,
  p_category text,
  p_image_url text,
  p_notes text,
  p_next_step text
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_project_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;
  if coalesce(length(btrim(p_title)), 0) = 0
    or coalesce(length(btrim(p_category)), 0) = 0 then
    raise exception 'Project title and category are required.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));
  update public.wip_projects
    set is_featured_in_currents = false, updated_at = now()
    where user_id = v_user_id and is_featured_in_currents
      and (p_project_id is null or id <> p_project_id);

  if p_project_id is null then
    insert into public.wip_projects (
      user_id, title, category, status, next_step, notes, image_url,
      is_featured_in_currents
    )
    values (
      v_user_id, btrim(p_title), btrim(p_category), 'active',
      nullif(btrim(p_next_step), ''), nullif(btrim(p_notes), ''),
      nullif(btrim(p_image_url), ''), true
    )
    returning id into v_project_id;
  else
    update public.wip_projects
      set title = btrim(p_title),
          category = btrim(p_category),
          status = 'active',
          next_step = nullif(btrim(p_next_step), ''),
          notes = nullif(btrim(p_notes), ''),
          image_url = nullif(btrim(p_image_url), ''),
          is_featured_in_currents = true,
          finished_at = null,
          updated_at = now()
      where id = p_project_id and user_id = v_user_id
      returning id into v_project_id;
    if not found then
      raise exception 'WIP project not found.';
    end if;
  end if;

  return v_project_id;
end;
$$;

revoke all on function public.set_wip_project_featured_in_currents(uuid, boolean)
  from public, anon;
grant execute on function public.set_wip_project_featured_in_currents(uuid, boolean)
  to authenticated;

revoke all on function public.save_currents_featured_wip(uuid, text, text, text, text, text)
  from public, anon;
grant execute on function public.save_currents_featured_wip(uuid, text, text, text, text, text)
  to authenticated;
