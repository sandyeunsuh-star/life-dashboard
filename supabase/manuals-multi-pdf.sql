-- Run in Supabase → SQL Editor (required for multi-PDF manuals).
-- After running, wait ~30s or reload the API schema if inserts still mention manual_files.

alter table public.manuals
  add column if not exists manual_files jsonb not null default '[]'::jsonb;

comment on column public.manuals.manual_files is
  'JSON array of { "path", "url", "name", "size" }. pdf_path / pdf_url / file_size_bytes mirror the first entry.';

-- Optional: backfill manual_files from existing single-PDF rows.
update public.manuals
set manual_files = jsonb_build_array(
  jsonb_build_object(
    'path', pdf_path,
    'url', pdf_url,
    'name', title || '.pdf',
    'size', file_size_bytes
  )
)
where manual_files = '[]'::jsonb
  and pdf_path is not null
  and pdf_url is not null;