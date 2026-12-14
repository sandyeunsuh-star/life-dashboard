"use client";

import { ChevronDown, CornerDownRight, Trash2 } from "lucide-react";
import { useCallback, useRef, useState } from "react";

import {
  WeeklyAnytimeClaimBadge,
  WeeklyTaskPointsBadge,
  WeeklyTaskPointsPicker,
} from "@/app/weekly/weekly-task-points";
import { weeklyTaskPoints } from "@/lib/weekly/task-points";
import {
  DAY_LABELS,
  type DayKey,
  type WeeklyDays,
  type WeeklyTask,
} from "@/lib/weekly/constants";
import { formatWeekDayDate } from "@/lib/weekly/dates";
import type { TidyTask } from "@/lib/supabase/types/tidy";
import type { TidyCategory } from "@/lib/supabase/types/tidy-category";
import { WeeklyTaskCategoryPopover } from "@/app/weekly/weekly-task-category-popover";

type DaySectionProps = {
  day: DayKey;
  weekStart: string;
  isToday: boolean;
  tasks: WeeklyTask[];
  tidyTasksById: Record<string, TidyTask>;
  categories: TidyCategory[];
  onCategoryChange: (task: WeeklyTask, categoryId: string | null, category?: TidyCategory) => void;
  onChange: (nextTasks: WeeklyTask[]) => void;
  onToggleTask: (task: WeeklyTask, checked: boolean) => Promise<void>;
  onAnytimeClaim: (task: WeeklyTask) => Promise<void>;
  onMoveToTomorrow: (taskId: string) => void;
  canMoveToTomorrow: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
};

export function DaySection({
  day,
  weekStart,
  isToday,
  tasks,
  tidyTasksById,
  categories,
  onCategoryChange,
  onChange,
  onToggleTask,
  onAnytimeClaim,
  onMoveToTomorrow,
  canMoveToTomorrow,
  collapsed,
  onToggleCollapsed,
}: DaySectionProps) {
  const addInputRef = useRef<HTMLInputElement>(null);
  const [newTaskCategoryId, setNewTaskCategoryId] = useState<string | null>(null);
  const [newTaskPoints, setNewTaskPoints] = useState(0);

  const updateTask = useCallback(
    (id: string, patch: Partial<WeeklyTask>) => {
      onChange(
        tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      );
    },
    [onChange, tasks],
  );

  const removeTask = useCallback(
    (id: string) => {
      onChange(tasks.filter((t) => t.id !== id));
    },
    [onChange, tasks],
  );

  const insertAfter = useCallback(
    (afterId: string | null, text = "") => {
      const newTask: WeeklyTask = {
        id: crypto.randomUUID(),
        text,
        checked: false,
        points: 0,
        category_id: null,
      };
      if (!afterId) {
        onChange([...tasks, newTask]);
        return newTask.id;
      }
      const idx = tasks.findIndex((t) => t.id === afterId);
      if (idx < 0) {
        onChange([...tasks, newTask]);
        return newTask.id;
      }
      const next = [...tasks];
      next.splice(idx + 1, 0, newTask);
      onChange(next);
      return newTask.id;
    },
    [onChange, tasks],
  );

  function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    const input = addInputRef.current;
    if (!input) return;
    const text = input.value.trim();
    if (!text) return;
    onChange([
      ...tasks,
      {
        id: crypto.randomUUID(),
        text,
        checked: false,
        points: newTaskPoints > 0 ? newTaskPoints : undefined,
        category_id: newTaskCategoryId,
      },
    ]);
    input.value = "";
  }

  const doneCount = tasks.filter((task) => task.checked).length;
  const totalCount = tasks.length;
  const allDone = totalCount > 0 && doneCount === totalCount;

  const sectionSurfaceClass = isToday
    ? "border-zinc-300 bg-white shadow-xs"
    : collapsed && allDone
      ? "border-zinc-200/80 bg-zinc-50/80"
      : "border-zinc-200 bg-white shadow-sm";

  return (
    <section
      className={`rounded-xl border ${sectionSurfaceClass} ${
        collapsed ? "p-3.5" : "p-4"
      }`}
    >
      <button
        type="button"
        onClick={onToggleCollapsed}
        className="flex w-full items-center justify-between gap-2 text-left"
        aria-expanded={!collapsed}
      >
        <span className="flex min-w-0 items-center gap-2">
          <ChevronDown
            className={`size-4 shrink-0 text-zinc-400 transition ${
              collapsed ? "-rotate-90" : ""
            }`}
          />
          <h3 className="truncate text-[11px] font-medium uppercase tracking-[0.08em] text-zinc-500">
            {DAY_LABELS[day]} {formatWeekDayDate(weekStart, day)}
          </h3>
          {isToday ? (
            <span className="shrink-0 rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.08em] text-white">
              Today
            </span>
          ) : null}
        </span>
        {collapsed ? (
          allDone ? (
            <span className="shrink-0 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[10px] font-semibold tabular-nums text-zinc-600">
              All done ({doneCount})
            </span>
          ) : (
            <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold tabular-nums text-amber-800">
              {doneCount}/{totalCount} · {totalCount - doneCount} left
            </span>
          )
        ) : null}
      </button>

      {collapsed ? null : (
        <>
          <ul className="mt-3 space-y-1">
            {tasks.map((task) => {
              const tidy = task.tidy_task_id
                ? tidyTasksById[task.tidy_task_id]
                : undefined;
              const isAnytimeLinked = tidy?.recurrence === "anytime";
              return (
                <TaskRow
                  key={task.id}
                  task={task}
                  points={weeklyTaskPoints(task)}
                  isAnytimeLinked={isAnytimeLinked}
                  categories={categories}
                  categoryId={
                    task.category_id ??
                    (task.tidy_task_id ? tidy?.category_id ?? null : null)
                  }
                  onCategoryChange={(categoryId, category) => onCategoryChange(task, categoryId, category)}
                  onToggle={(checked) => void onToggleTask(task, checked)}
                  onAnytimeClaim={
                    isAnytimeLinked
                      ? () => void onAnytimeClaim(task)
                      : undefined
                  }
                  onTextChange={(text) => updateTask(task.id, { text })}
                  onPointsChange={(points) =>
                    updateTask(task.id, {
                      points: points > 0 ? points : undefined,
                    })
                  }
                  onRemove={() => removeTask(task.id)}
                  onEnterBelow={() => insertAfter(task.id, "")}
                  onBackspaceEmpty={() => removeTask(task.id)}
                  onMoveToTomorrow={
                    canMoveToTomorrow && !task.checked
                      ? () => onMoveToTomorrow(task.id)
                      : undefined
                  }
                />
              );
            })}
          </ul>

          <form
            onSubmit={handleAddSubmit}
            className="mt-2 flex min-w-0 items-center gap-1.5"
          >
            <WeeklyTaskCategoryPopover
              categories={categories}
              value={newTaskCategoryId}
              onChange={(categoryId) => setNewTaskCategoryId(categoryId)}
            />
            <input
              ref={addInputRef}
              type="text"
              placeholder="Add task…"
              className="min-w-0 flex-1 border-0 bg-transparent py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none"
            />
            <div className="ml-auto flex shrink-0 items-center gap-1 tabular-nums">
              {newTaskPoints > 0 ? (
                <WeeklyTaskPointsBadge points={newTaskPoints} />
              ) : null}
              <WeeklyTaskPointsPicker
                value={newTaskPoints}
                onChange={setNewTaskPoints}
              />
            </div>
          </form>
        </>
      )}
    </section>
  );
}

type TaskRowProps = {
  task: WeeklyTask;
  points: number;
  isAnytimeLinked: boolean;
  categories: TidyCategory[];
  categoryId: string | null;
  onCategoryChange: (categoryId: string | null, category?: TidyCategory) => void;
  onToggle: (checked: boolean) => void;
  onAnytimeClaim?: () => void;
  onTextChange: (text: string) => void;
  onPointsChange: (points: number) => void;
  onRemove: () => void;
  onEnterBelow: () => string;
  onBackspaceEmpty: () => void;
  onMoveToTomorrow?: () => void;
};

function TaskRow({
  task,
  points,
  isAnytimeLinked,
  categories,
  categoryId,
  onCategoryChange,
  onToggle,
  onAnytimeClaim,
  onTextChange,
  onPointsChange,
  onRemove,
  onEnterBelow,
  onBackspaceEmpty,
  onMoveToTomorrow,
}: TaskRowProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const claimCount = task.anytime_claim_count ?? 0;
  const showPointsBadge = points > 0 && !isAnytimeLinked;

  return (
    <li className="group flex min-w-0 items-center gap-1.5 rounded-lg px-1 py-0.5 hover:bg-zinc-50/80">
      {isAnytimeLinked ? (
        <button
          type="button"
          onClick={onAnytimeClaim}
          className="shrink-0 rounded-md border border-zinc-300 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-900 hover:bg-white"
          title="Claim another"
        >
          +1
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onToggle(!task.checked)}
          className={`flex size-4 shrink-0 items-center justify-center rounded-full border transition ${
            task.checked
              ? "border-zinc-900 bg-zinc-900"
              : "border-zinc-300 bg-white hover:border-zinc-400"
          }`}
          aria-label={task.checked ? "Mark incomplete" : "Mark complete"}
        >
          {task.checked ? (
            <span className="size-1.5 rounded-full bg-white" />
          ) : null}
        </button>
      )}
      <WeeklyTaskCategoryPopover
        categories={categories}
        value={categoryId}
        onChange={onCategoryChange}
      />
      <input
        ref={inputRef}
        type="text"
        value={task.text}
        onChange={(e) => onTextChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            const newId = onEnterBelow();
            window.requestAnimationFrame(() => {
              const row = document.querySelector<HTMLInputElement>(
                `[data-task-id="${newId}"]`,
              );
              row?.focus();
            });
          } else if (
            e.key === "Backspace" &&
            task.text === "" &&
            !task.checked
          ) {
            e.preventDefault();
            onRemove();
          }
        }}
        data-task-id={task.id}
        className={`min-w-0 flex-1 border-0 bg-transparent py-1 text-sm text-zinc-900 outline-none ${
          task.checked ? "text-zinc-400 line-through" : ""
        }`}
      />
      <div className="ml-auto flex shrink-0 items-center gap-0.5 tabular-nums">
        {onMoveToTomorrow ? (
          <button
            type="button"
            onClick={onMoveToTomorrow}
            title="Move to tomorrow"
            aria-label="Move to tomorrow"
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-zinc-400 opacity-100 transition hover:bg-zinc-100 hover:text-zinc-900 sm:hidden md:opacity-0 md:group-hover:opacity-100"
          >
            <CornerDownRight className="size-3.5" aria-hidden />
          </button>
        ) : null}
        {onMoveToTomorrow ? (
          <button
            type="button"
            onClick={onMoveToTomorrow}
            title="Move to tomorrow"
            aria-label="Move to tomorrow"
            className="hidden shrink-0 items-center gap-0.5 rounded-md px-1.5 py-1 text-[11px] font-medium text-zinc-500 opacity-100 transition hover:bg-white hover:text-zinc-900 sm:inline-flex md:opacity-0 md:group-hover:opacity-100"
          >
            Tomorrow
            <CornerDownRight className="size-3" aria-hidden />
          </button>
        ) : null}
        {!task.tidy_task_id ? (
          <WeeklyTaskPointsPicker value={points} onChange={onPointsChange} />
        ) : null}
        {showPointsBadge ? <WeeklyTaskPointsBadge points={points} /> : null}
        {isAnytimeLinked ? (
          <>
            <WeeklyTaskPointsBadge points={points} />
            <WeeklyAnytimeClaimBadge count={claimCount} />
          </>
        ) : null}
        {!task.tidy_task_id ? (
          <button
            type="button"
            onClick={onRemove}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-zinc-400 opacity-100 transition hover:bg-rose-50 hover:text-rose-700 md:opacity-0 md:group-hover:opacity-100"
            aria-label="Remove task"
          >
            <Trash2 className="size-3.5" aria-hidden />
          </button>
        ) : null}
      </div>
    </li>
  );
}

export type { WeeklyDays };