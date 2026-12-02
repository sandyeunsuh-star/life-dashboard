alter table public.apothecary_blends
  add column if not exists is_saved_formula boolean not null default true;

update public.apothecary_blends
set is_saved_formula = false
where jsonb_array_length(recipe) = 1
  and title = (recipe->0->>'oil_name');

drop function if exists public.save_apothecary_blend(uuid, text, jsonb, boolean);
create or replace function public.save_apothecary_blend(
  p_id uuid,
  p_title text,
  p_recipe jsonb,
  p_set_active boolean,
  p_is_saved_formula boolean
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_blend_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;
  if nullif(btrim(p_title), '') is null
    or jsonb_typeof(p_recipe) <> 'array'
    or jsonb_array_length(p_recipe) < 1
    or jsonb_array_length(p_recipe) > 3 then
    raise exception 'A blend needs a name and one to three oils.';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_recipe) as item
    left join public.apothecary_oils oil
      on oil.id = (item->>'oil_id')::uuid
      and oil.user_id = v_user_id
      and oil.status = 'owned'
    where oil.id is null
      or nullif(btrim(item->>'oil_name'), '') is null
      or coalesce(lower(item->>'note_tier'), '') not in ('top', 'middle', 'base')
      or coalesce((item->>'drops')::integer, 0) not between 1 and 6
  ) then
    raise exception 'Blends need valid owned oils, note tiers, and one to six drops.';
  end if;

  if p_id is not null then
    perform 1
      from public.apothecary_blends
      where id = p_id and user_id = v_user_id;
    if not found then
      raise exception 'Blend not found.';
    end if;
  end if;

  if p_set_active then
    update public.apothecary_blends
      set is_active_diffuser = false, updated_at = now()
      where user_id = v_user_id and is_active_diffuser
        and (p_id is null or id <> p_id);
  end if;

  if p_id is null then
    insert into public.apothecary_blends (
      user_id, title, recipe, is_active_diffuser, is_saved_formula, updated_at
    ) values (
      v_user_id, btrim(p_title), p_recipe, p_set_active,
      coalesce(p_is_saved_formula, true), now()
    )
    returning id into v_blend_id;
  else
    update public.apothecary_blends
      set title = btrim(p_title),
          recipe = p_recipe,
          is_active_diffuser = p_set_active,
          is_saved_formula = coalesce(p_is_saved_formula, true),
          updated_at = now()
      where id = p_id and user_id = v_user_id
      returning id into v_blend_id;
  end if;
  return v_blend_id;
end;
$$;
