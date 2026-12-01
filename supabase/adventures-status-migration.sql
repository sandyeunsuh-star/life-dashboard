-- Add upcoming station support to existing Adventures data.

alter table public.adventures
  add column if not exists status text not null default 'visited';

alter table public.adventures
  alter column visit_date drop not null;

alter table public.adventures
  drop constraint if exists adventures_status_check;

alter table public.adventures
  add constraint adventures_status_check
  check (status in ('visited', 'upcoming'));
