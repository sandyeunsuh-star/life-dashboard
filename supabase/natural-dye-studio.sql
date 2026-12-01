-- Natural Dye Studio batches and their optional swatch photos.

create table if not exists public.natural_dye_batches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  dye_source text not null,
  dye_form text not null default 'Dried',
  fiber_type text not null check (
    fiber_type in ('Wool', 'Silk', 'Cotton', 'Linen', 'Alpaca', 'Blend')
  ),
  wof_grams numeric not null check (wof_grams > 0),
  mordant_pct numeric not null default 0 check (mordant_pct >= 0),
  mordant_type text not null check (
    mordant_type in (
      'Alum',
      'Alum + Cream of Tartar',
      'Soy Milk',
      'Tannin + Alum',
      'None'
    )
  ),
  cream_of_tartar_pct numeric not null default 0 check (cream_of_tartar_pct >= 0),
  dye_pct numeric not null default 0 check (dye_pct >= 0),
  modifier_pct numeric not null default 0 check (modifier_pct >= 0),
  modifier_type text not null check (
    modifier_type in ('None', 'Iron (Afterbath)', 'Citric Acid', 'Soda Ash')
  ),
  swatch_hex text not null check (swatch_hex ~ '^#[0-9A-Fa-f]{6}$'),
  batch_date date not null default current_date,
  vat_notes text,
  photo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists natural_dye_batches_user_date_idx
  on public.natural_dye_batches (user_id, batch_date desc, created_at desc);

alter table public.natural_dye_batches enable row level security;

drop policy if exists "Users read own natural dye batches"
  on public.natural_dye_batches;
create policy "Users read own natural dye batches"
  on public.natural_dye_batches for select
  using (auth.uid() = user_id);

drop policy if exists "Users insert own natural dye batches"
  on public.natural_dye_batches;
create policy "Users insert own natural dye batches"
  on public.natural_dye_batches for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users update own natural dye batches"
  on public.natural_dye_batches;
create policy "Users update own natural dye batches"
  on public.natural_dye_batches for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own natural dye batches"
  on public.natural_dye_batches;
create policy "Users delete own natural dye batches"
  on public.natural_dye_batches for delete
  using (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'dye-studio-images',
  'dye-studio-images',
  true,
  20971520,
  array['image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users read own dye studio images" on storage.objects;
drop policy if exists "Users upload own dye studio images" on storage.objects;
drop policy if exists "Users update own dye studio images" on storage.objects;
drop policy if exists "Users delete own dye studio images" on storage.objects;

create policy "Users read own dye studio images"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'dye-studio-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users upload own dye studio images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'dye-studio-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users update own dye studio images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'dye-studio-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "Users delete own dye studio images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'dye-studio-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
