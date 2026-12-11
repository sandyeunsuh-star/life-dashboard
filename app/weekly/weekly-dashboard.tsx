"use client";

import { ChevronLeft, ChevronRight, LayoutTemplate, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { backfillWeeklyCheckedPointTasks } from "@/lib/supabase/queries/weekly-tidy-sync";
import { revalidateAfterTidyPoints } from "@/lib/tidy/revalidate-after-points";

import type { ShipmentRow } from "@/lib/supabase/types/shipment";
import type { TidyTask } from "@/lib/supabase/types/tidy";
import type { VaultItem } from "@/lib/supabase/types/vault";
import type { UserSettingsRow } from "@/lib/supabase/types/user-settings";
import type { WeeklyPlanRow } from "@/lib/supabase/types/weekly-plan";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import {
  createShipment,
  deleteShipment,
  updateShipment,
} from "@/lib/supabase/queries/shipments";
import {
  updateRecurringTemplate,
  updateUserQuickCopy,
} from "@/lib/supabase/queries/user-settings";
import {
  startNextWeek,
  upsertWeeklyPlanDays,
} from "@/lib/supabase/queries/weekly-plans";
import {
  DAY_KEYS,
  type DayKey,
  type QuickCopySettings,
  type RecurringTemplate,
  type ShipmentStatus,
  type WeeklyDays,
  type WeeklyTask,
} from "@/lib/weekly/constants";
import { addDays, formatWeekRange, nextDayKey, parseDateString, todayDayKey, toDateString } from "@/lib/weekly/dates";
import { moveTaskToNextDay } from "@/lib/weekly/plan-helpers";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  claimAnytimeFromWeekly,
  syncWeeklyTaskChecked,
} from "@/lib/supabase/queries/weekly-tidy-sync";

import { DaySection } from "./day-section";
import { QuickCopyBar } from "./quick-copy-bar";
import { ShipmentsCard } from "./shipments-card";
import { VaultTemperatureWidget } from "./vault-temperature-widget";
import { TidyGuildProgressStrip } from "./tidy-guild-progress-strip";
import { CurrentsWhisperNudge } from "./currents-whisper-nudge";
import { GratitudeMiniWidget } from "./gratitude-mini-widget";
import { TemplateModal } from "./template-modal";
import type { TidyCategory } from "@/lib/supabase/types/tidy-category";
import { syncTidyPointLogCategory, syncTidyTaskCategory } from "@/lib/supabase/queries/tidy-categories";

type WeeklyDashboardProps = {
  initialPlan: WeeklyPlanRow;
  weekStarts: string[];
  settings: UserSettingsRow;
  initialShipments: ShipmentRow[];
  initialVaultPaused: VaultItem[];
  vaultPausedCount: number;
  initialTidyTasks: TidyTask[];
  initialCategories: TidyCategory[];
  currentsCurrentYm?: string;
  showCurrentsNudge?: boolean;
};

function addWeeklyCategoryDefaults(
  days: WeeklyDays,
  categories: TidyCategory[],
  tidyTasks: TidyTask[],
): WeeklyDays {
  const defaultCategoryId = categories[0]?.id;
  const tidyTasksById = new Map(tidyTasks.map((task) => [task.id, task]));
  const next = { ...days };
  for (const day of DAY_KEYS) {
    next[day] = (days[day] ?? []).map((task) => {
      if (task.category_id) return task;
      const linkedCategoryId = task.tidy_task_id
        ? tidyTasksById.get(task.tidy_task_id)?.category_id
        : null;
      const categoryId = linkedCategoryId ?? defaultCategoryId;
      return categoryId ? { ...task, category_id: categoryId } : task;
    });
  }
  return next;
}

export function WeeklyDashboard({
  initialPlan,
  weekStarts,
  settings,
  initialShipments,
  initialVaultPaused,
  vaultPausedCount,
  initialTidyTasks,
  initialCategories,
  currentsCurrentYm,
  showCurrentsNudge = false,
}: WeeklyDashboardProps) {
  const router = useRouter();
  const supabase = createBrowserClientInstance();

  const [plan, setPlan] = useState(initialPlan);
  const [days, setDays] = useState<WeeklyDays>(() =>
    addWeeklyCategoryDefaults(initialPlan.days, initialCategories, initialTidyTasks),
  );
  const [quickCopy, setQuickCopy] = useState<QuickCopySettings>(
    settings.quick_copy,
  );
  const [template, setTemplate] = useState<RecurringTemplate>(
    settings.recurring_template,
  );
  const [shipments, setShipments] = useState(initialShipments);
  const [categories, setCategories] = useState(initialCategories);
  const [tidyTasks, setTidyTasks] = useState(initialTidyTasks);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [nextWeekOpen, setNextWeekOpen] = useState(false);
  const [rollOver, setRollOver] = useState(true);
  const [startingWeek, setStartingWeek] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [tidyProgressRefresh, setTidyProgressRefresh] = useState(0);
  const [collapsedDays, setCollapsedDays] = useState<Record<DayKey, boolean>>({
    monday: false, tuesday: false, wednesday: false, thursday: false,
    friday: false, saturday: false, sunday: false,
  });

  const tidyTasksById = useMemo(() => {
    const map: Record<string, TidyTask> = {};
    for (const t of tidyTasks) {
      map[t.id] = t;
    }
    return map;
  }, [tidyTasks]);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const daysRef = useRef(days);
  daysRef.current = days;
  const backfilledRef = useRef(false);

  useEffect(() => {
    setPlan(initialPlan);
    setDays(addWeeklyCategoryDefaults(initialPlan.days, initialCategories, initialTidyTasks));

    const now = new Date();
    const todayKey = toDateString(now);
    const monday = parseDateString(initialPlan.week_start);
    const weekEndKey = toDateString(addDays(monday, 6));
    const activeWeek = initialPlan.week_start <= todayKey && weekEndKey >= todayKey;
    const nextCollapsed = {} as Record<DayKey, boolean>;
    DAY_KEYS.forEach((day, index) => {
      const dayKey = toDateString(addDays(monday, index));
      nextCollapsed[day] = activeWeek && dayKey < todayKey;
    });
    setCollapsedDays(nextCollapsed);
  }, [initialCategories, initialPlan, initialTidyTasks]);

  const persistDays = useCallback(
    (nextDays: WeeklyDays) => {
      setDays(nextDays);
      daysRef.current = nextDays;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(async () => {
        const { error } = await upsertWeeklyPlanDays(
          supabase,
          plan.id,
          nextDays,
        );
        if (error) {
          console.error(
            "[weekly_plans] save failed:",
            formatSupabaseError(error),
          );
        }
      }, 350);
    },
    [plan.id, supabase],
  );

  const weekIndex = weekStarts.indexOf(plan.week_start);
  const canGoNewer = weekIndex > 0;
  const canGoOlder =
    weekIndex >= 0 ? weekIndex < weekStarts.length - 1 : weekStarts.length > 0;

  function goToWeek(weekStart: string) {
    router.push(`/weekly?week=${weekStart}`);
  }

  function goNewer() {
    if (!canGoNewer) return;
    goToWeek(weekStarts[weekIndex - 1]);
  }

  function goOlder() {
    if (!canGoOlder) return;
    const idx = weekIndex < 0 ? weekStarts.length - 1 : weekIndex + 1;
    goToWeek(weekStarts[idx]);
  }

  const todayKey = todayDayKey(plan.week_start);

  function setDayTasks(day: DayKey, tasks: WeeklyDays[DayKey]) {
    const next = { ...daysRef.current, [day]: tasks };
    persistDays(next);
  }

  function handleMoveToTomorrow(day: DayKey, taskId: string) {
    const next = moveTaskToNextDay(daysRef.current, day, taskId);
    persistDays(next);
  }

  const showTidyToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 3600);
  }, []);

  const handleWeeklyCategoryChange = useCallback(
    async (task: WeeklyTask, categoryId: string, selectedCategory?: TidyCategory) => {
      const category = selectedCategory ?? categories.find((entry) => entry.id === categoryId);
      if (!category) {
        showTidyToast("Choose a valid icon category.");
        return;
      }
      const result = task.tidy_task_id
        ? await syncTidyTaskCategory(supabase, task.tidy_task_id, category.id, task.text)
        : await syncTidyPointLogCategory(supabase, {
            category,
            taskTitle: task.text,
            weeklyTaskId: task.id,
          });
      if (result.error) {
        console.error("[weekly] category history sync failed:", formatSupabaseError(result.error));
        showTidyToast("Could not update this task category.");
        return;
      }
      const nextDays = { ...daysRef.current };
      for (const day of DAY_KEYS) {
        nextDays[day] = (nextDays[day] ?? []).map((entry) =>
          entry.id === task.id
            ? {
                ...entry,
                category_id: category.id,
                icon_key: category.icon_key,
                color_token: category.color_token,
              }
            : entry,
        );
      }
      persistDays(nextDays);
      if (task.tidy_task_id) {
        setTidyTasks((current) =>
          current.map((entry) => entry.id === task.tidy_task_id
            ? { ...entry, category_id: category.id, icon_key: category.icon_key }
            : entry),
        );
      }
      showTidyToast(`Updated “${task.text}” category`);
      setTidyProgressRefresh((count) => count + 1);
    },
    [categories, persistDays, showTidyToast, supabase],
  );

  useEffect(() => {
    if (backfilledRef.current) return;
    backfilledRef.current = true;
    void (async () => {
      const { credited, error } = await backfillWeeklyCheckedPointTasks(
        supabase,
        plan.id,
        daysRef.current,
      );
      if (error) {
        console.error("[weekly] backfill points failed:", formatSupabaseError(error));
        return;
      }
      if (credited > 0) {
        showTidyToast(`+${credited} pts from completed Weekly tasks`);
        await revalidateAfterTidyPoints();
        setTidyProgressRefresh((n) => n + 1);
      }
    })();
  }, [plan.id, showTidyToast, supabase]);

  const handleToggleTask = useCallback(
    async (day: DayKey, task: WeeklyTask, checked: boolean) => {
      const priorDays = daysRef.current;
      const tidy = task.tidy_task_id
        ? tidyTasksById[task.tidy_task_id]
        : undefined;
      if (tidy?.recurrence === "anytime") {
        return;
      }

      const taskInPlan =
        (priorDays[day] ?? []).find((t) => t.id === task.id) ?? task;

      const nextDays = { ...priorDays };
      nextDays[day] = (nextDays[day] ?? []).map((t) =>
        t.id === task.id ? { ...t, checked } : t,
      );
      daysRef.current = nextDays;
      setDays(nextDays);

      const { days: serverDays, pointsDelta, error } =
        await syncWeeklyTaskChecked(
          supabase,
          plan.id,
          nextDays,
          day,
          { ...taskInPlan, checked },
          checked,
          tidy ?? null,
        );

      if (error) {
        console.error(
          "[weekly] point sync failed:",
          formatSupabaseError(error),
        );
        daysRef.current = priorDays;
        setDays(priorDays);
        showTidyToast("Could not sync Tidy points — check console");
        return;
      }
      if (serverDays) {
        if (saveTimer.current) clearTimeout(saveTimer.current);
        setDays(serverDays);
        daysRef.current = serverDays;
      }
      if (pointsDelta !== 0) {
        const sign = pointsDelta > 0 ? "+" : "";
        showTidyToast(`${sign}${pointsDelta} pts`);
        await revalidateAfterTidyPoints();
        setTidyProgressRefresh((n) => n + 1);
      }
    },
    [plan.id, showTidyToast, supabase, tidyTasksById],
  );

  const handleAnytimeClaim = useCallback(
    async (day: DayKey, task: WeeklyTask) => {
      if (!task.tidy_task_id) return;
      const tidy = tidyTasksById[task.tidy_task_id];
      if (!tidy || tidy.recurrence !== "anytime") return;

      const { days: serverDays, pointsDelta, error } =
        await claimAnytimeFromWeekly(
          supabase,
          plan.id,
          daysRef.current,
          day,
          task,
          tidy,
        );

      if (error) {
        console.error(formatSupabaseError(error));
        return;
      }
      if (serverDays) {
        if (saveTimer.current) clearTimeout(saveTimer.current);
        setDays(serverDays);
        daysRef.current = serverDays;
      }
      if (pointsDelta > 0) {
        showTidyToast(`+${pointsDelta} pts`);
        await revalidateAfterTidyPoints();
        setTidyProgressRefresh((n) => n + 1);
      }
    },
    [plan.id, showTidyToast, supabase, tidyTasksById],
  );

  return (
    <div className="space-y-5">
      <TidyGuildProgressStrip refreshToken={tidyProgressRefresh} />
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[10px] tracking-[0.2em] text-zinc-500 uppercase">
              Daily rhythm · Planner
            </p>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={goOlder}
                disabled={!canGoOlder}
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                aria-label="Previous week"
              >
                <ChevronLeft className="size-4" />
              </button>
              <h1 className="font-serif text-3xl font-medium tracking-tight text-zinc-900 sm:text-4xl">
                {formatWeekRange(plan.week_start)}
              </h1>
              <button
                type="button"
                onClick={goNewer}
                disabled={!canGoNewer}
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                aria-label="Next week"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const monday = parseDateString(plan.week_start);
                const today = toDateString(new Date());
                const weekEnd = toDateString(addDays(monday, 6));
                const activeWeek = plan.week_start <= today && weekEnd >= today;
                if (!activeWeek) {
                  setCollapsedDays({ monday: false, tuesday: false, wednesday: false, thursday: false, friday: false, saturday: false, sunday: false });
                  return;
                }
                const passedKeys = DAY_KEYS.filter((day) => toDateString(addDays(monday, DAY_KEYS.indexOf(day))) < today);
                const allPassedCollapsed = passedKeys.length > 0 && passedKeys.every((day) => collapsedDays[day]);
                setCollapsedDays((prev) => {
                  const next = { ...prev };
                  passedKeys.forEach((day) => { next[day] = !allPassedCollapsed; });
                  return next;
                });
              }}
              className="inline-flex items-center rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
            >
              {(() => {
                const monday = parseDateString(plan.week_start);
                const today = toDateString(new Date());
                const weekEnd = toDateString(addDays(monday, 6));
                const activeWeek = plan.week_start <= today && weekEnd >= today;
                if (!activeWeek) return "Expand all";
                const passedKeys = DAY_KEYS.filter((day) => toDateString(addDays(monday, DAY_KEYS.indexOf(day))) < today);
                return passedKeys.length > 0 && passedKeys.every((day) => collapsedDays[day]) ? "Expand all" : "Collapse past";
              })()}
            </button>
            <button
              type="button"
              onClick={() => setTemplateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <LayoutTemplate className="size-4" aria-hidden />
              Template
            </button>
            <button
              type="button"
              onClick={() => setNextWeekOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800"
            >
              <Plus className="size-4" aria-hidden />
              Start Next Week
            </button>
          </div>
        </div>

        <QuickCopyBar
          quickCopy={quickCopy}
          onSave={async (next) => {
            const { data, error } = await updateUserQuickCopy(supabase, next);
            if (error) throw error;
            if (data) setQuickCopy(data.quick_copy);
          }}
        />
      </div>

      {showCurrentsNudge && currentsCurrentYm ? (
        <CurrentsWhisperNudge currentYm={currentsCurrentYm} />
      ) : null}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <ShipmentsCard
          shipments={shipments}
          onCreate={async (payload) => {
            const { data, error } = await createShipment(supabase, payload);
            if (error) throw error;
            if (data) setShipments((s) => [data, ...s]);
          }}
          onUpdate={async (id, patch) => {
            const { data, error } = await updateShipment(supabase, id, {
              label: patch.label,
              status: patch.status as ShipmentStatus | undefined,
              tracking_number: patch.tracking_number,
              tracking_url: patch.tracking_url,
              notes: patch.notes,
              is_delivered: patch.is_delivered,
            });
            if (error) throw error;
            if (data) {
              setShipments((list) =>
                list.map((s) => (s.id === id ? data : s)),
              );
            }
          }}
          onDelete={async (id) => {
            const { error } = await deleteShipment(supabase, id);
            if (error) throw error;
            setShipments((list) => list.filter((s) => s.id !== id));
          }}
        />

        <VaultTemperatureWidget
          initialPaused={initialVaultPaused}
          totalPausedCount={vaultPausedCount}
        />
      </div>

      <GratitudeMiniWidget />

      <div className="grid gap-4 md:grid-cols-2">
        {DAY_KEYS.map((day) => (
          <DaySection
            key={day}
            day={day}
            weekStart={plan.week_start}
            isToday={todayKey === day}
            tasks={days[day] ?? []}
            tidyTasksById={tidyTasksById}
            categories={categories}
            onCategoryChange={(task, categoryId, category) => void handleWeeklyCategoryChange(task, categoryId, category)}
            onChange={(tasks) => setDayTasks(day, tasks)}
            onToggleTask={async (task, checked) => {
              await handleToggleTask(day, task, checked);
            }}
            onAnytimeClaim={async (task) => {
              await handleAnytimeClaim(day, task);
            }}
            onMoveToTomorrow={(taskId) => handleMoveToTomorrow(day, taskId)}
            canMoveToTomorrow={nextDayKey(day) !== null}
            collapsed={collapsedDays[day]}
            onToggleCollapsed={() =>
              setCollapsedDays((prev) => ({ ...prev, [day]: !prev[day] }))
            }
          />
        ))}
      </div>

      <TemplateModal
        open={templateOpen}
        template={template}
        categories={categories}
        onClose={() => setTemplateOpen(false)}
        onSave={async (next) => {
          const { data, error } = await updateRecurringTemplate(supabase, next);
          if (error) throw error;
          if (data) setTemplate(data.recurring_template);
          setTemplateOpen(false);
        }}
      />

      {toast ? (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-[70] -translate-x-1/2 rounded-xl border border-zinc-200 bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      ) : null}

      {nextWeekOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-zinc-900/20"
            aria-label="Close"
            onClick={() => setNextWeekOpen(false)}
          />
          <div className="relative z-10 w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-5 shadow-lg">
            <h2 className="text-sm font-semibold text-zinc-900">
              Start next week?
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Creates a plan for the following Monday using your template.
            </p>
            <label className="mt-4 flex cursor-pointer items-start gap-2 text-sm text-zinc-700">
              <input
                type="checkbox"
                checked={rollOver}
                onChange={(e) => setRollOver(e.target.checked)}
                className="mt-0.5 size-4 rounded border-zinc-300"
              />
              Roll over unchecked tasks from current week
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNextWeekOpen(false)}
                className="rounded-lg border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={startingWeek}
                onClick={async () => {
                  setStartingWeek(true);
                  try {
                    const { data, error } = await startNextWeek(supabase, {
                      currentWeekStart: plan.week_start,
                      rollOverUnchecked: rollOver,
                    });
                    if (error && error.code !== "week_exists") throw error;
                    setNextWeekOpen(false);
                    if (data) {
                      router.push(`/weekly?week=${data.week_start}`);
                      router.refresh();
                    }
                  } finally {
                    setStartingWeek(false);
                  }
                }}
                className="rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
              >
                {startingWeek ? "Creating…" : "Create week"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}