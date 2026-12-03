create table if not exists public.manuals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  brand text,
  model_number text,
  category text not null check (category in (
    'Appliances',
    'Electronics & Tech',
    'Home & HVAC',
    'Craft & Sewing',
    'Furniture & Other'
  )),
  room text,
  purchase_date date,
  warranty_notes text,
  notes text,
  pdf_url text not null,
  pdf_path text not null,
  file_size_bytes bigint not null check (file_size_bytes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists manuals_user_updated_idx
  on public.manuals (user_id, updated_at desc);

alter table public.manuals enable row level security;

drop policy if exists "Users manage own manuals" on public.manuals;
create policy "Users manage own manuals"
  on public.manuals for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public, allowed_mime_types)
values (
  'maintenance-manuals',
  'maintenance-manuals',
  true,
  array['application/pdf']
)
on conflict (id) do update set
  public = excluded.public,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users upload own maintenance manuals" on storage.objects;
create policy "Users upload own maintenance manuals"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'maintenance-manuals'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users update own maintenance manuals" on storage.objects;
create policy "Users update own maintenance manuals"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'maintenance-manuals'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'maintenance-manuals'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users delete own maintenance manuals" on storage.objects;
create policy "Users delete own maintenance manuals"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'maintenance-manuals'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
