"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import type { SendToWeeklyResult } from "@/app/tidy-guild/send-to-weekly";
import { TaskCard } from "@/app/tidy-guild/task-card";
import {
  TIDY_QUEST_SECTIONS,
  TIDY_RECURRENCE_LEGACY_ONE_OFF,
  type TidyQuestSectionId,
} from "@/lib/tidy/constants";
import { quickWinTaskMatch } from "@/lib/tidy/micro-steps";
import { isTaskEffectivelyComplete } from "@/lib/tidy/task-reset";
import type { TidyTask } from "@/lib/supabase/types/tidy";
import type { TidyCategory } from "@/lib/supabase/types/tidy-category";
import type { DayKey } from "@/lib/weekly/constants";

type TidyQuestSectionsProps = {
  tasks: TidyTask[];
  categories: TidyCategory[];
  onCategoryChange: (task: TidyTask, categoryId: string, category?: TidyCategory) => void;
  onCategoriesChange: (categories: TidyCategory[]) => void;
  quickWinsOnly: boolean;
  /** Monday YYYY-MM-DD for the active Weekly plan. */
  weekStart: string;
  todayDateIso: string;
  weeklySchedule: Record<string, DayKey>;
  /** ISO timestamp from server snapshot; keeps SSR and hydration in sync. */
  referenceNowIso: string;
  anytimeClaimCounts: Record<string, number>;
  undoingClaimTaskId: string | null;
  onClaim: (task: TidyTask) => void;
  onUndoClaim: (task: TidyTask) => void;
  onToggle: (task: TidyTask) => void;
  onToggleStep: (task: TidyTask, stepId: string, complete: boolean) => void;
  onEdit: (task: TidyTask) => void;
  onDelete: (task: TidyTask) => void;
  onWeeklyResult: (taskId: string, result: SendToWeeklyResult) => void;
  backdatingTaskId: string | null;
  onBackdate: (
    task: TidyTask,
    payload: { dateYmd: string; created_at: string },
  ) => void;
};

function taskSectionId(task: TidyTask): TidyQuestSectionId | null {
  if (task.recurrence === "anytime") return "anytime";
  if (
    task.recurrence === "side_quests" ||
    task.recurrence === TIDY_RECURRENCE_LEGACY_ONE_OFF
  ) {
    return "side_quests";
  }
  if (
    task.recurrence === "daily" ||
    task.recurrence === "weekly" ||
    task.recurrence === "biweekly" ||
    task.recurrence === "monthly"
  ) {
    return task.recurrence;
  }
  return null;
}

function includeInSection(
  task: TidyTask,
  sectionId: TidyQuestSectionId,
  referenceNow: Date,
): boolean {
  const bucket = taskSectionId(task);
  if (bucket !== sectionId) return false;

  if (sectionId === "side_quests") {
    return !isTaskEffectivelyComplete(task.recurrence, task.completed_at, referenceNow);
  }
  if (sectionId === "anytime") return true;

  const done = isTaskEffectivelyComplete(
    task.recurrence,
    task.completed_at,
    referenceNow,
  );
  return !done;
}

export function TidyQuestSections({
  tasks,
  categories,
  onCategoryChange,
  onCategoriesChange,
  quickWinsOnly,
  weekStart,
  todayDateIso,
  weeklySchedule,
  referenceNowIso,
  anytimeClaimCounts,
  undoingClaimTaskId,
  onClaim,
  onUndoClaim,
  onToggle,
  onToggleStep,
  onEdit,
  onDelete,
  onWeeklyResult,
  backdatingTaskId,
  onBackdate,
}: TidyQuestSectionsProps) {
  const referenceNow = useMemo(
    () => new Date(referenceNowIso),
    [referenceNowIso],
  );
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [anytimeSort, setAnytimeSort] = useState<"frequency" | "az">("frequency");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("tidy-anytime-sort");
      if (saved === "az") setAnytimeSort("az");
    } catch {
      /* ignore */
    }
  }, []);

  function updateAnytimeSort(mode: "frequency" | "az") {
    setAnytimeSort(mode);
    try {
      window.localStorage.setItem("tidy-anytime-sort", mode);
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="space-y-6">
      {TIDY_QUEST_SECTIONS.map((section) => {
        const sectionTasks = tasks
          .filter((task) => {
            if (!includeInSection(task, section.id, referenceNow)) return false;
            if (quickWinsOnly && !quickWinTaskMatch(task, true, referenceNow)) {
              return false;
            }
            return true;
          })
          .slice()
          .sort((a, b) => {
            if (section.id !== "anytime") return 0;
            if (anytimeSort === "az") {
              return a.title.localeCompare(b.title);
            }
            const claimDifference =
              (anytimeClaimCounts[b.id] ?? 0) - (anytimeClaimCounts[a.id] ?? 0);
            return claimDifference !== 0
              ? claimDifference
              : a.title.localeCompare(b.title);
          });

        return (
          <section key={section.id}>
            <div className="border-b border-zinc-200 pb-1">
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex min-w-0 items-baseline gap-2">
                  <h3 className="text-sm font-semibold text-zinc-900">
                    {section.title}
                  </h3>
                  <span className="text-[10px] font-medium tabular-nums text-zinc-500">
                    {sectionTasks.length}
                  </span>
                </div>
                {section.id === "anytime" ? (
                  <div className="flex shrink-0 items-center rounded-lg bg-zinc-100 p-0.5">
                    <button
                      type="button"
                      onClick={() => updateAnytimeSort("frequency")}
                      className={`rounded-md px-2.5 py-1 text-xs transition ${
                        anytimeSort === "frequency"
                          ? "border border-zinc-200 bg-white text-zinc-900 shadow-xs"
                          : "border border-transparent text-zinc-500 hover:text-zinc-900"
                      }`}
                      aria-pressed={anytimeSort === "frequency"}
                    >
                      By Frequency
                    </button>
                    <button
                      type="button"
                      onClick={() => updateAnytimeSort("az")}
                      className={`rounded-md px-2.5 py-1 text-xs transition ${
                        anytimeSort === "az"
                          ? "border border-zinc-200 bg-white text-zinc-900 shadow-xs"
                          : "border border-transparent text-zinc-500 hover:text-zinc-900"
                      }`}
                      aria-pressed={anytimeSort === "az"}
                    >
                      A–Z
                    </button>
                  </div>
                ) : null}
              </div>
              {section.subtitle ? (
                <p className="mt-0.5 text-xs text-zinc-600">{section.subtitle}</p>
              ) : null}
            </div>
            {sectionTasks.length === 0 ? (
              <p className="mt-2 text-sm text-zinc-500">No quests here yet.</p>
            ) : (
              <ul
                className={
                  section.id === "anytime"
                    ? "mt-2 grid w-full max-w-full grid-cols-1 items-stretch gap-2.5 sm:grid-cols-2 xl:grid-cols-3"
                    : "mt-2 flex w-full min-w-0 flex-col gap-2"
                }
              >
                {sectionTasks.map((task) => (
                  <li key={task.id} className="h-full min-w-0">
                    <TaskCard
                      task={task}
                      categories={categories}
                      onCategoryChange={onCategoryChange}
                      onCategoriesChange={onCategoriesChange}
                      claimCount={anytimeClaimCounts[task.id] ?? 0}
                      referenceNowIso={referenceNowIso}
                      onClaim={() => onClaim(task)}
                      onUndoClaim={
                        (anytimeClaimCounts[task.id] ?? 0) > 0
                          ? () => onUndoClaim(task)
                          : undefined
                      }
                      undoingClaim={undoingClaimTaskId === task.id}
                      onToggle={() => onToggle(task)}
                      onToggleStep={(stepId, complete) =>
                        onToggleStep(task, stepId, complete)
                      }
                      onEdit={() => onEdit(task)}
                      onDelete={() => onDelete(task)}
                      weekStart={weekStart}
                      weekStartForWeekly={weekStart}
                      todayDateIso={todayDateIso}
                      scheduledDay={weeklySchedule[task.id] ?? null}
                      onWeeklyResult={(result) =>
                        onWeeklyResult(task.id, result)
                      }
                      backdating={backdatingTaskId === task.id}
                      onBackdate={(payload) => onBackdate(task, payload)}
                    />
                  </li>
                ))}
              </ul>
            )}
            {section.id === "side_quests" ? (() => {
              const archived = tasks.filter((task) => {
                if (taskSectionId(task) !== "side_quests") return false;
                return isTaskEffectivelyComplete(task.recurrence, task.completed_at, referenceNow);
              });
              if (archived.length === 0) return null;
              return (
                <div className="mt-2 overflow-hidden rounded-xl border border-zinc-200 bg-white">
                  <button type="button" onClick={() => setArchiveOpen((open) => !open)} className="flex w-full items-center justify-between px-3 py-2.5 text-left" aria-expanded={archiveOpen}>
                    <span className="text-xs font-semibold text-zinc-700">Archived ({archived.length})</span>
                    <ChevronDown className={`size-4 text-zinc-500 transition ${archiveOpen ? "rotate-180" : ""}`} />
                  </button>
                  {archiveOpen ? (
                    <ul className="divide-y divide-zinc-100 border-t border-zinc-100">
                      {archived.map((task) => (
                        <li key={task.id} className="flex items-center gap-2 px-3 py-2.5">
                          <input type="checkbox" checked onChange={() => onToggle(task)} className="size-4 shrink-0 rounded border-zinc-400" aria-label={`Uncomplete ${task.title}`} />
                          <span className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-500 line-through">{task.title}</span>
                          <span className="shrink-0 rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-600">+{task.points}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              );
            })() : null}
          </section>
        );
      })}
    </div>
  );
}