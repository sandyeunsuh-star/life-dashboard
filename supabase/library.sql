-- Apply after the Tidy Guild and Annual Goals point-log migrations.
-- The Library: personal bookshelf and Tidy Guild finish rewards.

create table if not exists public.library_books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  author text,
  status text not null default 'tbr'
    check (status in ('reading', 'tbr', 'read')),
  cover_url text,
  reward_points integer not null default 30 check (reward_points >= 0),
  points_awarded boolean not null default false,
  finished_year integer,
  finished_date text
    check (
      finished_date is null
      or finished_date ~ '^[0-9]{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12][0-9]|3[01]))?$'
    ),
  rating integer check (rating is null or rating between 1 and 5),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists library_books_user_status_idx
  on public.library_books (user_id, status, finished_year desc);

alter table public.library_books enable row level security;

drop policy if exists "Users manage own library books" on public.library_books;
create policy "Users manage own library books"
  on public.library_books for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter table public.tidy_point_logs
  add column if not exists library_book_id uuid
    references public.library_books (id) on delete cascade;

alter table public.tidy_point_logs
  add column if not exists reason text;

create unique index if not exists tidy_point_logs_library_book_unique
  on public.tidy_point_logs (library_book_id)
  where library_book_id is not null;

drop policy if exists "Users delete own library book point logs"
  on public.tidy_point_logs;
create policy "Users delete own library book point logs"
  on public.tidy_point_logs for delete
  using (auth.uid() = user_id and kind = 'library_book');

alter table public.tidy_point_logs
  drop constraint if exists tidy_point_logs_kind_check;

alter table public.tidy_point_logs
  add constraint tidy_point_logs_kind_check
  check (kind in (
    'task_complete',
    'task_undo',
    'redeem',
    'micro_step',
    'micro_step_undo',
    'mystery_spin',
    'anytime_claim',
    'ad_hoc_win',
    'vault_skip',
    'weekly_task',
    'weekly_task_undo',
    'habit_checkin',
    'habit_checkin_undo',
    'habit_graduation',
    'gratitude',
    'home_lab',
    'ledger_win',
    'annual_goal',
    'library_book'
  ));

create or replace function public.save_library_book(
  p_id uuid,
  p_title text,
  p_author text,
  p_status text,
  p_cover_url text,
  p_reward_points integer,
  p_finished_year integer,
  p_finished_date text,
  p_rating integer,
  p_notes text
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_book public.library_books%rowtype;
  v_previous_status text;
  v_finished_year integer;
  v_finished_date text;
  v_points_changed boolean := false;
  v_deleted_logs integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;
  if nullif(btrim(p_title), '') is null then
    raise exception 'Book title is required.';
  end if;
  if p_status is null or p_status not in ('reading', 'tbr', 'read') then
    raise exception 'Invalid book status.';
  end if;
  if p_reward_points is null or p_reward_points < 0 then
    raise exception 'Reward points must be zero or greater.';
  end if;
  if p_rating is not null and p_rating not between 1 and 5 then
    raise exception 'Rating must be between 1 and 5.';
  end if;
  if p_cover_url is not null and p_cover_url !~ '^https?://' then
    raise exception 'Book cover URL must use HTTP or HTTPS.';
  end if;

  if p_status = 'read' then
    v_finished_date := nullif(btrim(p_finished_date), '');
    if v_finished_date is not null then
      if v_finished_date !~ '^[0-9]{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12][0-9]|3[01]))?$' then
        raise exception 'Finished date must use YYYY-MM or YYYY-MM-DD.';
      end if;
      if split_part(v_finished_date, '-', 1)::integer < 1 then
        raise exception 'Finished date must use a positive year.';
      end if;
      if length(v_finished_date) = 10 then
        begin
          perform v_finished_date::date;
        exception when others then
          raise exception 'Finished date must be a valid calendar date.';
        end;
      end if;
    end if;
    v_finished_year := coalesce(
      p_finished_year,
      case
        when v_finished_date is not null
          then split_part(v_finished_date, '-', 1)::integer
        else extract(year from current_date)::integer
      end
    );
    if v_finished_year < 1 then
      raise exception 'Finished year must be a positive year.';
    end if;
  else
    v_finished_year := null;
    v_finished_date := null;
  end if;

  if p_id is null then
    insert into public.library_books (
      user_id,
      title,
      author,
      status,
      cover_url,
      reward_points,
      finished_year,
      finished_date,
      rating,
      notes
    )
    values (
      v_user_id,
      btrim(p_title),
      nullif(btrim(p_author), ''),
      p_status,
      p_cover_url,
      p_reward_points,
      v_finished_year,
      v_finished_date,
      p_rating,
      nullif(btrim(p_notes), '')
    )
    returning * into v_book;
    v_previous_status := null;
  else
    select * into v_book
      from public.library_books
      where id = p_id and user_id = v_user_id
      for update;
    if not found then
      raise exception 'Book not found.';
    end if;
    v_previous_status := v_book.status;

    update public.library_books
      set title = btrim(p_title),
          author = nullif(btrim(p_author), ''),
          status = p_status,
          cover_url = p_cover_url,
          reward_points = p_reward_points,
          finished_year = v_finished_year,
          finished_date = v_finished_date,
          rating = p_rating,
          notes = nullif(btrim(p_notes), ''),
          updated_at = now()
      where id = p_id and user_id = v_user_id
      returning * into v_book;
  end if;

  if v_book.status = 'read'
      and not v_book.points_awarded
      and v_book.reward_points > 0
      and v_previous_status is distinct from 'read' then
    insert into public.tidy_point_logs (
      user_id,
      points,
      delta,
      kind,
      library_book_id,
      reason,
      note
    )
    values (
      v_user_id,
      v_book.reward_points,
      v_book.reward_points,
      'library_book',
      v_book.id,
      'Finished Book: ' || v_book.title,
      'Finished Book: ' || v_book.title
    );

    update public.library_books
      set points_awarded = true, updated_at = now()
      where id = v_book.id and user_id = v_user_id
      returning * into v_book;
    v_points_changed := true;
  elsif v_book.status <> 'read' then
    delete from public.tidy_point_logs
      where user_id = v_user_id
        and library_book_id = v_book.id
        and kind = 'library_book';
    get diagnostics v_deleted_logs = row_count;

    if v_book.points_awarded or v_deleted_logs > 0 then
      update public.library_books
        set points_awarded = false, updated_at = now()
        where id = v_book.id and user_id = v_user_id
        returning * into v_book;
      v_points_changed := v_deleted_logs > 0;
    end if;
  end if;

  return jsonb_build_object(
    'book', to_jsonb(v_book),
    'points_changed', v_points_changed
  );
end;
$$;

revoke all on function public.save_library_book(
  uuid, text, text, text, text, integer, integer, text, integer, text
) from public, anon;
grant execute on function public.save_library_book(
  uuid, text, text, text, text, integer, integer, text, integer, text
) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('library-covers', 'library-covers', true, 10485760, array['image/webp'])
on conflict (id) do update set public = true;

drop policy if exists "Users read library covers" on storage.objects;
create policy "Users read library covers"
  on storage.objects for select to authenticated
  using (bucket_id = 'library-covers');

drop policy if exists "Users upload own library covers" on storage.objects;
create policy "Users upload own library covers"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'library-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users update own library covers" on storage.objects;
create policy "Users update own library covers"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'library-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users delete own library covers" on storage.objects;
create policy "Users delete own library covers"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'library-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
