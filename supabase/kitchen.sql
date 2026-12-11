-- Kitchen: Use Me First pantry + Paprika spotlight (run after apothecary migration)

create table if not exists public.kitchen_pantry_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  note text,
  location text not null default 'Pantry'
    check (location in ('Pantry', 'Fridge', 'Freezer', 'Spice Rack')),
  reward_points integer not null default 10 check (reward_points >= 0),
  is_used_up boolean not null default false,
  used_up_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists kitchen_pantry_items_user_active_idx
  on public.kitchen_pantry_items (user_id, is_used_up, created_at asc);

alter table public.kitchen_pantry_items enable row level security;

drop policy if exists "Users manage own kitchen pantry" on public.kitchen_pantry_items;
create policy "Users manage own kitchen pantry"
  on public.kitchen_pantry_items for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.kitchen_recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  paprika_uid text,
  paprika_hash text,
  title text not null,
  categories text[] not null default '{}',
  ingredients_text text,
  directions_text text,
  prep_time text,
  cook_time text,
  source_url text,
  photo_url text,
  is_spotlight boolean not null default true,
  is_cooked boolean not null default false,
  cooked_at timestamptz,
  reward_points integer not null default 25 check (reward_points >= 0),
  synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.kitchen_recipes
  add column if not exists paprika_hash text;

create unique index if not exists kitchen_recipes_user_paprika_uid_unique
  on public.kitchen_recipes (user_id, paprika_uid)
  where paprika_uid is not null;

create index if not exists kitchen_recipes_user_spotlight_idx
  on public.kitchen_recipes (user_id, is_spotlight, is_cooked, synced_at desc nulls last);

alter table public.kitchen_recipes enable row level security;

drop policy if exists "Users manage own kitchen recipes" on public.kitchen_recipes;
create policy "Users manage own kitchen recipes"
  on public.kitchen_recipes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter table public.tidy_point_logs
  add column if not exists kitchen_pantry_item_id uuid
    references public.kitchen_pantry_items (id) on delete cascade;

alter table public.tidy_point_logs
  add column if not exists kitchen_recipe_id uuid
    references public.kitchen_recipes (id) on delete cascade;

create unique index if not exists tidy_point_logs_kitchen_pantry_unique
  on public.tidy_point_logs (kitchen_pantry_item_id)
  where kitchen_pantry_item_id is not null;

create unique index if not exists tidy_point_logs_kitchen_recipe_unique
  on public.tidy_point_logs (kitchen_recipe_id)
  where kitchen_recipe_id is not null;

drop policy if exists "Users delete own kitchen point logs"
  on public.tidy_point_logs;
create policy "Users delete own kitchen point logs"
  on public.tidy_point_logs for delete
  using (
    auth.uid() = user_id
    and kind in ('kitchen_pantry', 'kitchen_recipe')
  );

alter table public.tidy_point_logs
  drop constraint if exists tidy_point_logs_kind_check;

alter table public.tidy_point_logs
  add constraint tidy_point_logs_kind_check
  check (kind in (
    'task_complete', 'task_undo', 'redeem', 'micro_step', 'micro_step_undo',
    'mystery_spin', 'anytime_claim', 'ad_hoc_win', 'vault_skip',
    'weekly_task', 'weekly_task_undo', 'habit_checkin', 'habit_checkin_undo',
    'habit_graduation', 'gratitude', 'home_lab', 'ledger_win', 'annual_goal',
    'library_book', 'apothecary', 'kitchen_pantry', 'kitchen_recipe'
  ));