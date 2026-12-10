-- Run after tidy-guild.sql, tidy-point-task-names-migration.sql,
-- weekly-tidy-sync.sql, and home-lab.sql.

create table if not exists public.tidy_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  icon_key text not null,
  label text not null,
  color_token text not null default 'sky'
    check (color_token in (
      'sky', 'emerald', 'zinc', 'purple', 'indigo',
      'rose', 'amber', 'teal', 'orange', 'lime'
    )),
  sort_order integer not null default 0
);

create index if not exists tidy_categories_user_sort_idx
  on public.tidy_categories (user_id, sort_order, label);
create unique index if not exists tidy_categories_user_icon_label_idx
  on public.tidy_categories (user_id, icon_key, label);

alter table public.tidy_categories enable row level security;

drop policy if exists "Users manage own tidy categories"
  on public.tidy_categories;
create policy "Users manage own tidy categories"
  on public.tidy_categories for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter table public.tidy_tasks
  add column if not exists category_id uuid
    references public.tidy_categories (id) on delete set null;

alter table public.home_lab_items
  add column if not exists tidy_category_id uuid
    references public.tidy_categories (id) on delete set null;

alter table public.tidy_point_logs
  add column if not exists quick_task_id uuid,
  add column if not exists category_id uuid
    references public.tidy_categories (id) on delete set null,
  add column if not exists category_label text,
  add column if not exists icon_key text,
  add column if not exists color_token text,
  add column if not exists task_title text;

update public.tidy_point_logs
set quick_task_id = coalesce(tidy_task_id, task_id)
where quick_task_id is null
  and coalesce(tidy_task_id, task_id) is not null;

create index if not exists tidy_point_logs_quick_task_idx
  on public.tidy_point_logs (quick_task_id);

drop policy if exists "Users update own tidy point logs"
  on public.tidy_point_logs;
create policy "Users update own tidy point logs"
  on public.tidy_point_logs for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.sync_tidy_point_log_category(
  p_user_id uuid,
  p_category_id uuid,
  p_label text,
  p_icon_key text,
  p_color_token text,
  p_task_ids uuid[] default '{}',
  p_weekly_task_ids text[] default '{}',
  p_home_lab_item_ids uuid[] default '{}',
  p_task_titles text[] default '{}'
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'Not authorized to update these point logs';
  end if;

  update public.tidy_point_logs as point_log
  set category_id = p_category_id,
      category_label = p_label,
      icon_key = p_icon_key,
      color_token = p_color_token,
      task_title = coalesce(
        point_log.task_title,
        nullif(btrim(to_jsonb(point_log)->>'title'), ''),
        nullif(btrim(point_log.note), ''),
        nullif(btrim(point_log.reason), '')
      )
  where point_log.user_id = p_user_id
    and (
      point_log.category_id = p_category_id
      or point_log.task_id = any(coalesce(p_task_ids, '{}'))
      or point_log.tidy_task_id = any(coalesce(p_task_ids, '{}'))
      or point_log.quick_task_id = any(coalesce(p_task_ids, '{}'))
      or point_log.weekly_task_id = any(coalesce(p_weekly_task_ids, '{}'))
      or point_log.home_lab_item_id = any(coalesce(p_home_lab_item_ids, '{}'))
      or exists (
        select 1
        from unnest(coalesce(p_task_titles, '{}')) as wanted(title)
        where lower(btrim(wanted.title)) = lower(btrim(regexp_replace(
          coalesce(
            point_log.task_title,
            to_jsonb(point_log)->>'title',
            point_log.note,
            point_log.reason,
            ''
          ),
          '^(weekly:|home lab solved:)\s*',
          '',
          'i'
        )))
      )
    );
end;
$$;

create or replace function public.edit_tidy_category(
  p_category_id uuid,
  p_label text,
  p_icon_key text,
  p_color_token text
)
returns public.tidy_categories
language plpgsql
security invoker
set search_path = public
as $$
declare
  category_row public.tidy_categories;
  task_ids uuid[];
  task_titles text[];
  weekly_titles text[];
  weekly_ids text[];
  home_lab_titles text[];
  home_lab_ids uuid[];
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.tidy_categories
  set label = nullif(btrim(p_label), ''),
      icon_key = p_icon_key,
      color_token = p_color_token
  where id = p_category_id
    and user_id = auth.uid()
  returning * into category_row;

  if category_row.id is null then
    raise exception 'Category not found';
  end if;
  if category_row.label is null then
    raise exception 'Category label is required';
  end if;

  select coalesce(array_agg(id), '{}'), coalesce(array_agg(title), '{}')
  into task_ids, task_titles
  from public.tidy_tasks
  where user_id = auth.uid() and category_id = p_category_id;

  update public.tidy_tasks
  set icon_key = p_icon_key
  where user_id = auth.uid() and category_id = p_category_id;

  select coalesce(array_agg(task->>'id'), '{}')
  into weekly_ids
  from public.weekly_plans plan,
       jsonb_each(plan.days) day_tasks,
       jsonb_array_elements(day_tasks.value) task
  where plan.user_id = auth.uid()
    and task->>'category_id' = p_category_id::text;

  select coalesce(array_agg(task->>'text'), '{}')
  into weekly_titles
  from public.weekly_plans plan,
       jsonb_each(plan.days) day_tasks,
       jsonb_array_elements(day_tasks.value) task
  where plan.user_id = auth.uid()
    and task->>'category_id' = p_category_id::text
    and nullif(btrim(task->>'text'), '') is not null;

  select coalesce(array_agg(id), '{}')
  into home_lab_ids
  from public.home_lab_items
  where user_id = auth.uid() and tidy_category_id = p_category_id;

  select coalesce(array_agg(title), '{}')
  into home_lab_titles
  from public.home_lab_items
  where user_id = auth.uid()
    and tidy_category_id = p_category_id
    and nullif(btrim(title), '') is not null;

  task_titles := task_titles || weekly_titles || home_lab_titles;

  perform public.sync_tidy_point_log_category(
    auth.uid(),
    p_category_id,
    category_row.label,
    category_row.icon_key,
    category_row.color_token,
    task_ids,
    weekly_ids,
    home_lab_ids,
    task_titles
  );
  return category_row;
end;
$$;

create or replace function public.sync_tidy_task_category(
  p_task_id uuid,
  p_category_id uuid,
  p_task_title text
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  category_row public.tidy_categories;
begin
  select * into category_row
  from public.tidy_categories
  where id = p_category_id and user_id = auth.uid();

  if category_row.id is null then
    raise exception 'Category not found';
  end if;

  update public.tidy_tasks
  set category_id = p_category_id,
      icon_key = category_row.icon_key
  where id = p_task_id and user_id = auth.uid();

  if not found then
    raise exception 'Task not found';
  end if;

  update public.weekly_plans as plan
  set days = (
    select jsonb_object_agg(day.key, day.tasks)
    from (
      select day.key,
        (
          select coalesce(jsonb_agg(
            case
              when task->>'tidy_task_id' = p_task_id::text
                then jsonb_set(task, '{category_id}', to_jsonb(p_category_id::text), true)
              else task
            end
          ), '[]'::jsonb)
          from jsonb_array_elements(day.value) as task
        ) as tasks
      from jsonb_each(plan.days) as day
    ) as day
  )
  where plan.user_id = auth.uid()
    and exists (
      select 1
      from jsonb_each(plan.days) as day,
           jsonb_array_elements(day.value) as task
      where task->>'tidy_task_id' = p_task_id::text
    );

  perform public.sync_tidy_point_log_category(
    auth.uid(),
    p_category_id,
    category_row.label,
    category_row.icon_key,
    category_row.color_token,
    array[p_task_id],
    '{}',
    '{}',
    array[p_task_title]
  );
end;
$$;

grant execute on function public.sync_tidy_point_log_category(
  uuid, uuid, text, text, text, uuid[], text[], uuid[], text[]
) to authenticated;
grant execute on function public.edit_tidy_category(
  uuid, text, text, text
) to authenticated;
grant execute on function public.sync_tidy_task_category(
  uuid, uuid, text
) to authenticated;
