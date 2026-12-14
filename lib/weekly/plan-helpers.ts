import type { TidyCategoryColor } from "@/lib/supabase/types/tidy-category";

import {
  DAY_KEYS,
  DEFAULT_RECURRING_TEMPLATE,
  EMPTY_WEEKLY_DAYS,
  type DayKey,
  type RecurringTemplate,
  type RecurringTemplateEntry,
  type RecurringTemplateTask,
  type WeeklyDays,
  type WeeklyTask,
} from "./constants";

/** Parse one quick-paste line (`Gym: +20`, `Running 15 pts`, or plain title). */
export function parseRecurringTemplatePasteLine(line: string): {
  title: string;
  points: number;
} {
  const trimmed = line.trim();
  if (!trimmed) return { title: "", points: 0 };

  const plusSuffix = trimmed.match(/^(.*?)\s+\+\s*(\d+)\s*$/);
  if (plusSuffix) {
    const rawTitle = plusSuffix[1].trimEnd();
    const hadColon = /:\s*$/.test(rawTitle);
    const stem = rawTitle.replace(/:\s*$/, "").trim();
    const title =
      (hadColon && stem ? `${stem}:` : stem || rawTitle.trim()) || trimmed;
    const points = Math.max(0, Math.floor(Number(plusSuffix[2]) || 0));
    return { title, points };
  }

  const ptsWord = trimmed.match(/^(.*?)\s+(\d+)\s*pts?\s*$/i);
  if (ptsWord) {
    const rawTitle = ptsWord[1].trimEnd();
    const title = rawTitle || trimmed;
    const points = Math.max(0, Math.floor(Number(ptsWord[2]) || 0));
    return { title, points };
  }

  return { title: trimmed, points: 0 };
}

export function normalizeRecurringTemplateTask(
  entry: RecurringTemplateEntry,
): RecurringTemplateTask {
  if (typeof entry === "string") {
    return { title: entry, categoryId: null, points: 0 };
  }
  const title = typeof entry.title === "string" ? entry.title : "";
  const categoryId =
    typeof entry.categoryId === "string" && entry.categoryId
      ? entry.categoryId
      : null;
  const pointsRaw = entry.points;
  const points =
    typeof pointsRaw === "number" && pointsRaw > 0
      ? Math.floor(pointsRaw)
      : 0;
  return { title, categoryId, points };
}

export function normalizeRecurringTemplateDay(
  entries: RecurringTemplateEntry[] | undefined,
): RecurringTemplateTask[] {
  if (!Array.isArray(entries)) return [];
  return entries.map(normalizeRecurringTemplateTask);
}

export function normalizeWeeklyDays(raw: unknown): WeeklyDays {
  const base = { ...EMPTY_WEEKLY_DAYS };
  if (!raw || typeof raw !== "object") return base;
  const record = raw as Record<string, unknown>;
  for (const day of DAY_KEYS) {
    const items = record[day];
    if (!Array.isArray(items)) continue;
    base[day] = items
      .filter((t) => t && typeof t === "object")
      .map((t) => {
        const row = t as Record<string, unknown>;
        const pointsRaw = row.points;
        const points =
          typeof pointsRaw === "number" && pointsRaw > 0
            ? Math.floor(pointsRaw)
            : 0;
        const tidyId =
          typeof row.tidy_task_id === "string" && row.tidy_task_id
            ? row.tidy_task_id
            : null;
        const categoryId =
          typeof row.category_id === "string" && row.category_id
            ? row.category_id
            : null;
        const claimRaw = row.anytime_claim_count;
        const anytime_claim_count =
          typeof claimRaw === "number" && claimRaw > 0
            ? Math.floor(claimRaw)
            : 0;
        const iconKey =
          typeof row.icon_key === "string" && row.icon_key ? row.icon_key : null;
        const colorToken =
          typeof row.color_token === "string" && row.color_token
            ? (row.color_token as TidyCategoryColor)
            : null;
        return {
          id:
            typeof row.id === "string" && row.id
              ? row.id
              : crypto.randomUUID(),
          text: typeof row.text === "string" ? row.text : "",
          checked: Boolean(row.checked),
          ...(points > 0 ? { points } : {}),
          ...(tidyId ? { tidy_task_id: tidyId } : {}),
          ...(categoryId ? { category_id: categoryId } : {}),
          ...(iconKey ? { icon_key: iconKey } : {}),
          ...(colorToken ? { color_token: colorToken } : {}),
          ...(anytime_claim_count > 0 ? { anytime_claim_count } : {}),
        } satisfies WeeklyTask;
      });
  }
  return base;
}

export function normalizeRecurringTemplate(raw: unknown): RecurringTemplate {
  const base: RecurringTemplate = { ...DEFAULT_RECURRING_TEMPLATE };
  if (!raw || typeof raw !== "object") return base;
  const record = raw as Record<string, unknown>;
  for (const day of DAY_KEYS) {
    const items = record[day];
    if (!Array.isArray(items)) continue;
    base[day] = items
      .map((item): RecurringTemplateEntry | null => {
        if (typeof item === "string") return item;
        if (!item || typeof item !== "object") return null;
        const row = item as Record<string, unknown>;
        const title = typeof row.title === "string" ? row.title : "";
        const categoryId =
          typeof row.categoryId === "string" && row.categoryId
            ? row.categoryId
            : null;
        const pointsRaw = row.points;
        const points =
          typeof pointsRaw === "number" && pointsRaw > 0
            ? Math.floor(pointsRaw)
            : 0;
        return { title, categoryId, points };
      })
      .filter((entry): entry is RecurringTemplateEntry => entry !== null);
  }
  return base;
}

type TemplateCategoryLookup = {
  id: string;
  icon_key: string;
  color_token: TidyCategoryColor;
};

function templateTasksForDay(
  template: RecurringTemplate,
  day: DayKey,
  categories: TemplateCategoryLookup[],
): WeeklyTask[] {
  const byId = new Map(categories.map((category) => [category.id, category]));
  return normalizeRecurringTemplateDay(template[day]).map((entry) => {
    const category = entry.categoryId ? byId.get(entry.categoryId) : undefined;
    return {
      id: crypto.randomUUID(),
      text: entry.title,
      checked: false,
      ...(entry.points > 0 ? { points: entry.points } : {}),
      ...(entry.categoryId ? { category_id: entry.categoryId } : {}),
      ...(category
        ? { icon_key: category.icon_key, color_token: category.color_token }
        : {}),
    };
  });
}

export function buildDaysFromTemplate(
  template: RecurringTemplate,
  categories: TemplateCategoryLookup[] = [],
): WeeklyDays {
  const days = { ...EMPTY_WEEKLY_DAYS };
  for (const day of DAY_KEYS) {
    days[day] = templateTasksForDay(template, day, categories);
  }
  return days;
}

export function serializeRecurringTemplateForStorage(
  template: RecurringTemplate,
): RecurringTemplate {
  const next = { ...template };
  for (const day of DAY_KEYS) {
    next[day] = normalizeRecurringTemplateDay(template[day]).map((task) => ({
      title: task.title,
      categoryId: task.categoryId,
      points: task.points > 0 ? task.points : 0,
    }));
  }
  return next;
}

export function collectUncheckedTasks(days: WeeklyDays): WeeklyTask[] {
  const out: WeeklyTask[] = [];
  for (const day of DAY_KEYS) {
    for (const task of days[day] ?? []) {
      if (!task.checked && task.text.trim()) {
        out.push({
          ...task,
          id: crypto.randomUUID(),
          checked: false,
        });
      }
    }
  }
  return out;
}

export function applyRolloverToMonday(
  days: WeeklyDays,
  rolled: WeeklyTask[],
): WeeklyDays {
  if (rolled.length === 0) return days;
  return {
    ...days,
    monday: [...rolled, ...days.monday],
  };
}

export function moveTaskToNextDay(
  days: WeeklyDays,
  fromDay: DayKey,
  taskId: string,
): WeeklyDays {
  const next = nextDayKey(fromDay);
  if (!next) return days;
  const fromTasks = days[fromDay];
  const task = fromTasks.find((t) => t.id === taskId);
  if (!task || task.checked) return days;
  return {
    ...days,
    [fromDay]: fromTasks.filter((t) => t.id !== taskId),
    [next]: [...days[next], { ...task, id: crypto.randomUUID(), checked: false }],
  };
}

function nextDayKey(day: DayKey): DayKey | null {
  const i = DAY_KEYS.indexOf(day);
  if (i < 0 || i >= DAY_KEYS.length - 1) return null;
  return DAY_KEYS[i + 1];
}