alter table public.wip_projects
  add column if not exists reference_images jsonb not null default '[]'::jsonb;

create table if not exists public.inspo_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (length(btrim(title)) > 0),
  image_url text not null,
  image_path text not null,
  content_hash text,
  tags text[] not null default '{}',
  notes text,
  source_url text,
  is_archived boolean not null default false,
  promoted_wip_id uuid references public.wip_projects (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.inspo_items
  add column if not exists content_hash text;

create index if not exists inspo_items_user_created_idx
  on public.inspo_items (user_id, created_at desc);
create index if not exists inspo_items_user_content_hash_idx
  on public.inspo_items (user_id, content_hash);
create index if not exists inspo_items_user_archived_idx
  on public.inspo_items (user_id, is_archived, created_at desc);
create index if not exists inspo_items_tags_idx
  on public.inspo_items using gin (tags);

alter table public.inspo_items enable row level security;
drop policy if exists "Users manage own inspo items" on public.inspo_items;
create policy "Users manage own inspo items"
  on public.inspo_items for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.update_inspo_item_tags(
  p_inspo_ids uuid[],
  p_add_tags text[] default '{}',
  p_remove_tags text[] default '{}'
)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_item_count integer;
  v_expected_count integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  select count(distinct selected_id)
    into v_expected_count
    from unnest(coalesce(p_inspo_ids, '{}'::uuid[])) as selected(selected_id);
  if v_expected_count = 0 then
    raise exception 'Select at least one inspiration screenshot.';
  end if;

  perform id
    from public.inspo_items
    where id = any(p_inspo_ids) and user_id = v_user_id
    for update;
  get diagnostics v_item_count = row_count;
  if v_item_count <> v_expected_count then
    raise exception 'One or more selected inspiration items could not be found.';
  end if;

  update public.inspo_items as item
    set tags = coalesce((
      select array_agg(deduplicated.tag order by deduplicated.ordinality)
        from (
          select distinct on (lower(btrim(candidate.tag)))
            btrim(candidate.tag) as tag,
            candidate.ordinality
          from unnest(
            coalesce(item.tags, '{}'::text[]) || coalesce(p_add_tags, '{}'::text[])
          ) with ordinality as candidate(tag, ordinality)
          where btrim(candidate.tag) <> ''
            and not exists (
              select 1
                from unnest(coalesce(p_remove_tags, '{}'::text[])) as removed(tag)
                where lower(btrim(removed.tag)) = lower(btrim(candidate.tag))
            )
          order by lower(btrim(candidate.tag)), candidate.ordinality
        ) as deduplicated
    ), '{}'::text[]),
    updated_at = now()
    where item.id = any(p_inspo_ids) and item.user_id = v_user_id;
end;
$$;

revoke all on function public.update_inspo_item_tags(uuid[], text[], text[])
  from public, anon;
grant execute on function public.update_inspo_item_tags(uuid[], text[], text[])
  to authenticated;

create or replace function public.promote_inspo_to_wip(
  p_inspo_ids uuid[],
  p_title text,
  p_category text,
  p_status text
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_project_id uuid;
  v_image_url text;
  v_reference_images jsonb;
  v_item_count integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;
  if coalesce(length(btrim(p_title)), 0) = 0
    or coalesce(length(btrim(p_category)), 0) = 0 then
    raise exception 'Project title and category are required.';
  end if;
  if p_status not in ('active', 'idea') then
    raise exception 'Project stage must be active or idea.';
  end if;
  if coalesce(cardinality(p_inspo_ids), 0) = 0 then
    raise exception 'Select at least one inspiration screenshot.';
  end if;

  perform id
    from public.inspo_items
    where id = any(p_inspo_ids) and user_id = v_user_id
    for update;
  get diagnostics v_item_count = row_count;
  if v_item_count <> cardinality(p_inspo_ids) then
    raise exception 'One or more selected inspiration items could not be found.';
  end if;

  select count(*), (array_agg(image_url order by array_position(p_inspo_ids, id)))[1],
    jsonb_agg(image_url order by array_position(p_inspo_ids, id))
    into v_item_count, v_image_url, v_reference_images
    from public.inspo_items
    where id = any(p_inspo_ids) and user_id = v_user_id;

  insert into public.wip_projects (
    user_id, title, category, status, image_url, reference_images
  )
  values (
    v_user_id, btrim(p_title), btrim(p_category), p_status,
    v_image_url, v_reference_images
  )
  returning id into v_project_id;

  update public.inspo_items
    set is_archived = true, promoted_wip_id = v_project_id, updated_at = now()
    where id = any(p_inspo_ids) and user_id = v_user_id;

  return v_project_id;
end;
$$;

revoke all on function public.promote_inspo_to_wip(uuid[], text, text, text)
  from public, anon;
grant execute on function public.promote_inspo_to_wip(uuid[], text, text, text)
  to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('inspo-gallery-images', 'inspo-gallery-images', true, 10485760, array['image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users read own inspo gallery images" on storage.objects;
drop policy if exists "Users upload own inspo gallery images" on storage.objects;
drop policy if exists "Users update own inspo gallery images" on storage.objects;
drop policy if exists "Users delete own inspo gallery images" on storage.objects;

create policy "Users read own inspo gallery images"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'inspo-gallery-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users upload own inspo gallery images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'inspo-gallery-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users update own inspo gallery images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'inspo-gallery-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users delete own inspo gallery images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'inspo-gallery-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
