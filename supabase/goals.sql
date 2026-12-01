-- Annual Goals, Word of the Year, memory photos, and Tidy Guild rewards.

create table if not exists public.goal_years (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  year integer not null,
  word_of_year text,
  intention text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, year)
);

create table if not exists public.annual_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  year integer not null,
  goal_number integer not null check (goal_number >= 1),
  title text not null default '',
  category text not null default 'Personal'
    check (category in ('Personal', 'Creative', 'Home', 'Health', 'Adventure', 'Money')),
  is_completed boolean not null default false,
  completed_at date,
  reward_points integer not null default 50 check (reward_points >= 0),
  points_awarded boolean not null default false,
  memory_notes text,
  photo_urls text[] not null default '{}',
  photo_captions text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, year, goal_number)
);

create index if not exists goal_years_user_year_idx
  on public.goal_years (user_id, year);
create index if not exists annual_goals_user_year_number_idx
  on public.annual_goals (user_id, year, goal_number);

alter table public.goal_years enable row level security;
alter table public.annual_goals enable row level security;

drop policy if exists "Users manage own goal years" on public.goal_years;
create policy "Users manage own goal years"
  on public.goal_years for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own annual goals" on public.annual_goals;
create policy "Users manage own annual goals"
  on public.annual_goals for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter table public.tidy_point_logs
  add column if not exists annual_goal_id uuid
    references public.annual_goals (id) on delete cascade;

alter table public.tidy_point_logs
  add column if not exists reason text;

create unique index if not exists tidy_point_logs_annual_goal_unique
  on public.tidy_point_logs (annual_goal_id)
  where annual_goal_id is not null;

drop policy if exists "Users delete own annual goal point logs"
  on public.tidy_point_logs;
create policy "Users delete own annual goal point logs"
  on public.tidy_point_logs for delete
  using (auth.uid() = user_id and kind = 'annual_goal');

alter table public.tidy_point_logs
  drop constraint if exists tidy_point_logs_kind_check;

alter table public.tidy_point_logs
  add constraint tidy_point_logs_kind_check
  check (kind in (
    'task_complete',
    'task_undo',
    'redeem',
    'micro_step',
    'micro_step_undo',
    'mystery_spin',
    'anytime_claim',
    'ad_hoc_win',
    'vault_skip',
    'weekly_task',
    'weekly_task_undo',
    'habit_checkin',
    'habit_checkin_undo',
    'habit_graduation',
    'gratitude',
    'home_lab',
    'ledger_win',
    'annual_goal'
  ));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('goal-images', 'goal-images', true, 10485760, array['image/webp'])
on conflict (id) do update set public = true;

drop policy if exists "Users read goal images" on storage.objects;
create policy "Users read goal images"
  on storage.objects for select to authenticated
  using (bucket_id = 'goal-images');

drop policy if exists "Users upload own goal images" on storage.objects;
create policy "Users upload own goal images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'goal-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users update own goal images" on storage.objects;
create policy "Users update own goal images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'goal-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users delete own goal images" on storage.objects;
create policy "Users delete own goal images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'goal-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
