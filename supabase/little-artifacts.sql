-- Little Artifacts: one doodle and note per day.

create table if not exists public.little_artifacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_date date not null,
  year integer not null,
  title text not null default '',
  note text not null default '',
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint little_artifacts_user_entry_date_unique unique (user_id, entry_date)
);

create index if not exists little_artifacts_user_year_date_idx
  on public.little_artifacts (user_id, year, entry_date);

create or replace function public.set_little_artifacts_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists little_artifacts_updated_at
  on public.little_artifacts;
create trigger little_artifacts_updated_at
  before update on public.little_artifacts
  for each row execute function public.set_little_artifacts_updated_at();

alter table public.little_artifacts enable row level security;

drop policy if exists "Users read own little artifacts"
  on public.little_artifacts;
drop policy if exists "Users insert own little artifacts"
  on public.little_artifacts;
drop policy if exists "Users update own little artifacts"
  on public.little_artifacts;
drop policy if exists "Users delete own little artifacts"
  on public.little_artifacts;

create policy "Users read own little artifacts"
  on public.little_artifacts for select
  using (auth.uid() = user_id);
create policy "Users insert own little artifacts"
  on public.little_artifacts for insert
  with check (auth.uid() = user_id);
create policy "Users update own little artifacts"
  on public.little_artifacts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "Users delete own little artifacts"
  on public.little_artifacts for delete
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.little_artifacts to authenticated;

notify pgrst, 'reload schema';
