-- Surface real Tidy task names on point logs and history.
alter table public.tidy_point_logs
  add column if not exists tidy_task_id uuid references public.tidy_tasks (id) on delete set null,
  add column if not exists note text;

create index if not exists tidy_point_logs_tidy_task_idx
  on public.tidy_point_logs (tidy_task_id);
