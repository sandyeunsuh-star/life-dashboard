-- The Ledger — Payoff gamification (run after money-jar-ledger.sql)

create table if not exists public.ledger_payoff_loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  linked_ledger_item_id uuid,
  amortization_type text not null default 'equal_monthly_payment'
    check (amortization_type in ('equal_monthly_payment', 'equal_principal', 'custom')),
  original_principal numeric(14, 0) not null check (original_principal > 0),
  current_principal numeric(14, 0) not null check (current_principal >= 0),
  annual_interest_rate numeric(8, 4) not null default 0 check (annual_interest_rate >= 0),
  term_months integer not null check (term_months > 0),
  start_date date not null,
  payment_day_of_month integer check (
    payment_day_of_month is null
    or (payment_day_of_month >= 1 and payment_day_of_month <= 31)
  ),
  interest_basis text not null default 'actual_365'
    check (interest_basis in ('actual_365', 'monthly_12')),
  custom_monthly_payment numeric(14, 0),
  prepayment_fee_rate numeric(8, 4) not null default 0 check (prepayment_fee_rate >= 0),
  fee_free_after_date date not null,
  calm_prefs jsonb not null default '{
    "showRemainingBalance": true,
    "showRemainingLifetimeInterest": true,
    "showOriginalPayoffDate": true,
    "showFullAmortizationSchedule": false,
    "maskKrwAmounts": false
  }'::jsonb,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  constraint ledger_payoff_loans_user_item_fkey
    foreign key (user_id, linked_ledger_item_id)
    references public.ledger_items (user_id, id) on delete set null
);

create table if not exists public.ledger_payoff_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  loan_id uuid not null,
  title text not null check (length(trim(title)) > 0),
  target_remaining_balance numeric(14, 0),
  target_percent_paid numeric(5, 2),
  bonus_points integer not null default 50 check (bonus_points >= 0),
  achieved_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  constraint ledger_payoff_milestones_loan_fkey
    foreign key (user_id, loan_id)
    references public.ledger_payoff_loans (user_id, id) on delete cascade,
  check (
    target_remaining_balance is not null
    or target_percent_paid is not null
  )
);

create table if not exists public.ledger_payoff_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  loan_id uuid not null,
  payment_date date not null,
  payment_kind text not null default 'extra_principal'
    check (payment_kind in ('scheduled', 'manual_override', 'extra_principal')),
  schedule_period date,
  principal_amount numeric(14, 0) not null default 0,
  interest_amount numeric(14, 0) not null default 0,
  extra_principal numeric(14, 0) not null default 0,
  prepayment_fee numeric(14, 0) not null default 0,
  interest_dividend_choice text
    check (interest_dividend_choice is null or interest_dividend_choice in ('reapply', 'joy_vault')),
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, id),
  constraint ledger_payoff_payments_loan_fkey
    foreign key (user_id, loan_id)
    references public.ledger_payoff_loans (user_id, id) on delete cascade
);

create index if not exists ledger_payoff_loans_user_sort_idx
  on public.ledger_payoff_loans (user_id, sort_order);
create index if not exists ledger_payoff_milestones_loan_sort_idx
  on public.ledger_payoff_milestones (user_id, loan_id, sort_order);
create index if not exists ledger_payoff_payments_loan_date_idx
  on public.ledger_payoff_payments (user_id, loan_id, payment_date desc);

alter table public.ledger_payoff_loans enable row level security;
alter table public.ledger_payoff_milestones enable row level security;
alter table public.ledger_payoff_payments enable row level security;

drop policy if exists "Users manage own ledger payoff loans" on public.ledger_payoff_loans;
create policy "Users manage own ledger payoff loans"
  on public.ledger_payoff_loans for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own ledger payoff milestones" on public.ledger_payoff_milestones;
create policy "Users manage own ledger payoff milestones"
  on public.ledger_payoff_milestones for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own ledger payoff payments" on public.ledger_payoff_payments;
create policy "Users manage own ledger payoff payments"
  on public.ledger_payoff_payments for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter table public.tidy_point_logs
  add column if not exists ledger_payoff_payment_id uuid
    references public.ledger_payoff_payments (id) on delete cascade;

alter table public.tidy_point_logs
  add column if not exists ledger_payoff_milestone_id uuid
    references public.ledger_payoff_milestones (id) on delete cascade;

create unique index if not exists tidy_point_logs_ledger_payoff_payment_unique
  on public.tidy_point_logs (ledger_payoff_payment_id)
  where ledger_payoff_payment_id is not null;

create unique index if not exists tidy_point_logs_ledger_payoff_milestone_unique
  on public.tidy_point_logs (ledger_payoff_milestone_id)
  where ledger_payoff_milestone_id is not null;

alter table public.tidy_point_logs
  drop constraint if exists tidy_point_logs_kind_check;

alter table public.tidy_point_logs
  add constraint tidy_point_logs_kind_check
  check (kind in (
    'task_complete', 'task_undo', 'redeem', 'micro_step', 'micro_step_undo',
    'mystery_spin', 'anytime_claim', 'ad_hoc_win', 'vault_skip',
    'weekly_task', 'weekly_task_undo', 'habit_checkin', 'habit_checkin_undo',
    'habit_graduation', 'gratitude', 'home_lab', 'ledger_win', 'annual_goal',
    'library_book', 'apothecary', 'kitchen_pantry', 'kitchen_recipe', 'ledger_payoff'
  ));

-- Run on existing Supabase projects that already created ledger_payoff_loans:
alter table public.ledger_payoff_loans
  add column if not exists payment_day_of_month integer check (
    payment_day_of_month is null
    or (payment_day_of_month >= 1 and payment_day_of_month <= 31)
  );

alter table public.ledger_payoff_loans
  add column if not exists interest_basis text not null default 'actual_365';

alter table public.ledger_payoff_loans
  drop constraint if exists ledger_payoff_loans_interest_basis_check;

alter table public.ledger_payoff_loans
  add constraint ledger_payoff_loans_interest_basis_check
  check (interest_basis in ('actual_365', 'monthly_12'));