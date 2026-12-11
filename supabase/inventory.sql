create table if not exists public.inventory_collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (length(btrim(title)) > 0),
  subtitle text,
  description text,
  icon text,
  cover_image_url text,
  custom_field_defs jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  collection_id uuid not null,
  name text not null check (length(btrim(name)) > 0),
  status text not null default 'owned' check (status in ('owned', 'wishlist')),
  quantity integer not null default 1,
  has_scraps boolean not null default false,
  scrap_note text,
  image_url text,
  color_hex text,
  tags text[] not null default '{}',
  notes text,
  custom_fields jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (collection_id, user_id)
    references public.inventory_collections (id, user_id) on delete cascade
);

alter table public.inventory_items add column if not exists purchase_date date;

create index if not exists inventory_collections_user_created_idx
  on public.inventory_collections (user_id, created_at desc);
create index if not exists inventory_items_user_collection_created_idx
  on public.inventory_items (user_id, collection_id, created_at);

alter table public.inventory_collections enable row level security;
alter table public.inventory_items enable row level security;

drop policy if exists "Users manage own inventory collections" on public.inventory_collections;
create policy "Users manage own inventory collections"
  on public.inventory_collections for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own inventory items" on public.inventory_items;
create policy "Users manage own inventory items"
  on public.inventory_items for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('inventory-images', 'inventory-images', true, 10485760, array['image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users read own inventory images" on storage.objects;
drop policy if exists "Users upload own inventory images" on storage.objects;
drop policy if exists "Users update own inventory images" on storage.objects;
drop policy if exists "Users delete own inventory images" on storage.objects;

create policy "Users read own inventory images"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'inventory-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users upload own inventory images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'inventory-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users update own inventory images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'inventory-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users delete own inventory images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'inventory-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
