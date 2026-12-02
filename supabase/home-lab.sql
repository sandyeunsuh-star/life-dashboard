-- Home Lab problem-solving / R&D Kanban

create table if not exists public.home_lab_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  category text not null check (category in ('Home & Maintenance', 'Organization', 'Tech / Gear', 'Pet Care', 'Routines')),
  friction_level text not null default 'Medium' check (friction_level in ('Low', 'Medium', 'High')),
  status text not null default 'open' check (status in ('open', 'testing', 'solved')),
  reward_points integer not null default 25 check (reward_points >= 0),
  pain_points text,
  hypothesis text,
  supplies text,
  solution_notes text,
  image_url text,
  after_image_url text,
  points_awarded boolean not null default false,
  solved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.home_lab_items
  add column if not exists after_image_url text;

create index if not exists home_lab_items_user_status_idx
  on public.home_lab_items (user_id, status, updated_at desc);

alter table public.home_lab_items enable row level security;

create policy "Users read own home lab items"
  on public.home_lab_items for select using (auth.uid() = user_id);
create policy "Users insert own home lab items"
  on public.home_lab_items for insert with check (auth.uid() = user_id);
create policy "Users update own home lab items"
  on public.home_lab_items for update using (auth.uid() = user_id);
create policy "Users delete own home lab items"
  on public.home_lab_items for delete using (auth.uid() = user_id);

alter table public.tidy_point_logs
  add column if not exists home_lab_item_id uuid
    references public.home_lab_items (id) on delete set null;

alter table public.tidy_point_logs
  drop constraint if exists tidy_point_logs_kind_check;

alter table public.tidy_point_logs
  add constraint tidy_point_logs_kind_check
  check (kind in (
    'task_complete', 'task_undo', 'redeem', 'micro_step', 'micro_step_undo',
    'mystery_spin', 'anytime_claim', 'ad_hoc_win', 'vault_skip',
    'weekly_task', 'weekly_task_undo', 'habit_checkin', 'habit_checkin_undo',
    'habit_graduation', 'gratitude', 'home_lab'
 ));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('home-lab-images', 'home-lab-images', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true;

create policy "Users read home lab images"
  on storage.objects for select to authenticated
  using (bucket_id = 'home-lab-images');

create policy "Users upload own home lab images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'home-lab-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users update own home lab images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'home-lab-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users delete own home lab images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'home-lab-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
