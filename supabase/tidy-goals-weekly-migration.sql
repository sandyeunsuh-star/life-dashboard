-- Add adjustable weekly Tidy Guild point goals to existing databases.
alter table public.tidy_goals
  add column if not exists weekly_goal integer;

update public.tidy_goals
set weekly_goal = 300
where weekly_goal is null;

alter table public.tidy_goals
  alter column weekly_goal set default 300,
  alter column weekly_goal set not null;

alter table public.tidy_goals
  drop constraint if exists tidy_goals_weekly_goal_check;

alter table public.tidy_goals
  add constraint tidy_goals_weekly_goal_check check (weekly_goal > 0);
