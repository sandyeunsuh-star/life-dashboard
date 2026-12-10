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
