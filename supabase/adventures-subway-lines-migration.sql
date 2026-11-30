-- Support multiple subway lines per Adventures station.
alter table public.adventures
  add column if not exists subway_lines jsonb;

update public.adventures
set subway_lines = jsonb_build_array(subway_line)
where subway_lines is null or jsonb_typeof(subway_lines) <> 'array';

alter table public.adventures
  alter column subway_lines set default '[]'::jsonb,
  alter column subway_lines set not null;
