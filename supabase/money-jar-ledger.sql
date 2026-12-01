-- Money Jar / The Ledger

create table if not exists public.ledger_anchor (
  user_id uuid primary key references auth.users (id) on delete cascade,
  reminder text not null default
    'YNAB is reconciled. Bills are covered. Month-to-month shifts are normal data, not danger.',
  status_label text not null default 'Essentials Covered · Steady Ground',
  soft_numbers_mode boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.ledger_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);

create table if not exists public.ledger_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  group_id uuid not null,
  name text not null check (length(trim(name)) > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  constraint ledger_items_user_group_fkey
    foreign key (user_id, group_id)
    references public.ledger_groups (user_id, id) on delete cascade
);

create table if not exists public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id uuid not null,
  month_date date not null check (extract(day from month_date) = 1),
  amount numeric(14, 0) not null default 0,
  context_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, item_id, month_date),
  constraint ledger_entries_user_item_fkey
    foreign key (user_id, item_id)
    references public.ledger_items (user_id, id) on delete cascade
);

create table if not exists public.ledger_wins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  win_text text not null check (length(trim(win_text)) > 0),
  created_at timestamptz not null default now(),
  unique (user_id, id)
);

create index if not exists ledger_groups_user_sort_idx
  on public.ledger_groups (user_id, sort_order);
create index if not exists ledger_items_user_group_sort_idx
  on public.ledger_items (user_id, group_id, sort_order);
create index if not exists ledger_entries_user_month_idx
  on public.ledger_entries (user_id, month_date);
create index if not exists ledger_wins_user_created_idx
  on public.ledger_wins (user_id, created_at desc);

alter table public.ledger_anchor enable row level security;
alter table public.ledger_groups enable row level security;
alter table public.ledger_items enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.ledger_wins enable row level security;

drop policy if exists "Users manage own ledger anchor" on public.ledger_anchor;
create policy "Users manage own ledger anchor"
  on public.ledger_anchor for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own ledger groups" on public.ledger_groups;
create policy "Users manage own ledger groups"
  on public.ledger_groups for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own ledger items" on public.ledger_items;
create policy "Users manage own ledger items"
  on public.ledger_items for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own ledger entries" on public.ledger_entries;
create policy "Users manage own ledger entries"
  on public.ledger_entries for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own ledger wins" on public.ledger_wins;
create policy "Users manage own ledger wins"
  on public.ledger_wins for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter table public.tidy_point_logs
  add column if not exists ledger_win_id uuid
    references public.ledger_wins (id) on delete cascade;

alter table public.tidy_point_logs
  add column if not exists reason text;

create unique index if not exists tidy_point_logs_ledger_win_unique
  on public.tidy_point_logs (ledger_win_id)
  where ledger_win_id is not null;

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
    'ledger_win'
  ));
