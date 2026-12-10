-- The Apothecary: personal essential-oil shelf, diffuser recipes, and daily ritual rewards.
-- Run after the current Tidy Guild point-log migrations.

create table if not exists public.apothecary_oils (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  brand text,
  status text not null default 'owned' check (status in ('owned', 'wishlist')),
  ownership_status text not null default 'owned'
    check (ownership_status in ('owned', 'wishlist')),
  note_tier text check (note_tier is null or note_tier in ('Top', 'Middle', 'Base')),
  sets text[] not null default '{}',
  set_name text,
  moods text[] not null default '{}',
  mood text,
  scent_types text[] not null default '{}',
  scent_type text,
  bottle_size text,
  catalog_number text,
  set_count integer,
  image_url text,
  is_running_low boolean not null default false,
  aroma_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.apothecary_oils
  add column if not exists ownership_status text not null default 'owned',
  add column if not exists set_name text,
  add column if not exists mood text,
  add column if not exists scent_type text,
  add column if not exists bottle_size text,
  add column if not exists catalog_number text,
  add column if not exists set_count integer,
  add column if not exists image_url text;

alter table public.apothecary_oils
  drop constraint if exists apothecary_oils_ownership_status_check;
alter table public.apothecary_oils
  add constraint apothecary_oils_ownership_status_check
  check (ownership_status in ('owned', 'wishlist'));

update public.apothecary_oils
  set ownership_status = status,
      set_name = sets[1],
      mood = moods[1],
      scent_type = scent_types[1]
  where ownership_status is distinct from status
    or set_name is null
    or mood is null
    or scent_type is null;

create index if not exists apothecary_oils_user_status_name_idx
  on public.apothecary_oils (user_id, status, name);

alter table public.apothecary_oils enable row level security;
drop policy if exists "Users manage own apothecary oils" on public.apothecary_oils;
create policy "Users manage own apothecary oils"
  on public.apothecary_oils for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.apothecary_blends (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (length(btrim(title)) > 0),
  recipe jsonb not null check (jsonb_typeof(recipe) = 'array'),
  is_active_diffuser boolean not null default false,
  is_saved_formula boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.apothecary_blends
  add column if not exists is_saved_formula boolean not null default true;
update public.apothecary_blends
set is_saved_formula = false
where jsonb_array_length(recipe) = 1
  and title = (recipe->0->>'oil_name');

create unique index if not exists apothecary_one_active_blend_per_user
  on public.apothecary_blends (user_id)
  where is_active_diffuser;
create index if not exists apothecary_blends_user_updated_idx
  on public.apothecary_blends (user_id, updated_at desc);

alter table public.apothecary_blends enable row level security;
drop policy if exists "Users manage own apothecary blends" on public.apothecary_blends;
create policy "Users manage own apothecary blends"
  on public.apothecary_blends for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.apothecary_diffuse_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  blend_id uuid references public.apothecary_blends (id) on delete set null,
  title text not null,
  oil_ids uuid[] not null,
  recipe jsonb not null check (jsonb_typeof(recipe) = 'array'),
  diffused_at timestamptz not null default now()
);

create index if not exists apothecary_diffuse_logs_user_date_idx
  on public.apothecary_diffuse_logs (user_id, diffused_at desc);

alter table public.apothecary_diffuse_logs enable row level security;
drop policy if exists "Users manage own apothecary diffuse logs"
  on public.apothecary_diffuse_logs;
create policy "Users manage own apothecary diffuse logs"
  on public.apothecary_diffuse_logs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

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
    raise exception 'Blends can only use owned oils with one to six drops.';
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

alter table public.tidy_point_logs
  add column if not exists apothecary_ritual_date date;

create unique index if not exists tidy_point_logs_apothecary_ritual_day_unique
  on public.tidy_point_logs (user_id, apothecary_ritual_date)
  where apothecary_ritual_date is not null;

alter table public.tidy_point_logs
  drop constraint if exists tidy_point_logs_kind_check;
alter table public.tidy_point_logs
  add constraint tidy_point_logs_kind_check
  check (kind in (
    'task_complete', 'task_undo', 'redeem', 'micro_step', 'micro_step_undo',
    'mystery_spin', 'anytime_claim', 'ad_hoc_win', 'vault_skip',
    'weekly_task', 'weekly_task_undo', 'habit_checkin', 'habit_checkin_undo',
    'habit_graduation', 'gratitude', 'home_lab', 'ledger_win', 'annual_goal',
    'library_book', 'apothecary'
  ));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'apothecary-images',
  'apothecary-images',
  true,
  10485760,
  array['image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users read own apothecary images" on storage.objects;
drop policy if exists "Users upload own apothecary images" on storage.objects;
drop policy if exists "Users update own apothecary images" on storage.objects;
drop policy if exists "Users delete own apothecary images" on storage.objects;

create policy "Users read own apothecary images"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'apothecary-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users upload own apothecary images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'apothecary-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users update own apothecary images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'apothecary-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users delete own apothecary images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'apothecary-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
