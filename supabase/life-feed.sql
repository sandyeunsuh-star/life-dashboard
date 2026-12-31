-- Life micro-post feed (private single-user threads-style journal)

create table if not exists public.life_micro_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  parent_id uuid references public.life_micro_posts (id) on delete cascade,
  body text not null default '',
  photo_url text,
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists life_micro_posts_user_created_idx
  on public.life_micro_posts (user_id, created_at desc);

create index if not exists life_micro_posts_user_pinned_idx
  on public.life_micro_posts (user_id, is_pinned desc, created_at desc)
  where parent_id is null;

create index if not exists life_micro_posts_parent_idx
  on public.life_micro_posts (parent_id, created_at asc)
  where parent_id is not null;

alter table public.life_micro_posts enable row level security;

drop policy if exists "Users read own micro posts" on public.life_micro_posts;
drop policy if exists "Users insert own micro posts" on public.life_micro_posts;
drop policy if exists "Users update own micro posts" on public.life_micro_posts;
drop policy if exists "Users delete own micro posts" on public.life_micro_posts;

create policy "Users read own micro posts"
  on public.life_micro_posts for select
  using (auth.uid() = user_id);
create policy "Users insert own micro posts"
  on public.life_micro_posts for insert
  with check (auth.uid() = user_id);
create policy "Users update own micro posts"
  on public.life_micro_posts for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users delete own micro posts"
  on public.life_micro_posts for delete
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.life_micro_posts to authenticated;

notify pgrst, 'reload schema';