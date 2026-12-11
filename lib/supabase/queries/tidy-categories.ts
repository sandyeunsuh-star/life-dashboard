import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "../errors";
import { requireAuthUser } from "../require-auth-user";
import { TIDY_ICON_OPTIONS } from "@/lib/tidy/constants";
import type { TidyCategory, TidyCategoryColor } from "../types/tidy-category";

const CATEGORY_SELECT =
  "id, user_id, icon_key, label, color_token, sort_order";

const DEFAULT_CATEGORIES: {
  icon_key: string;
  label: string;
  color_token: TidyCategoryColor;
}[] = [
  { icon_key: "sparkles", label: "General Tidying", color_token: "purple" },
  { icon_key: "leaf", label: "Plants & Greenery", color_token: "emerald" },
  { icon_key: "mail", label: "Digital & Home Lab", color_token: "sky" },
  { icon_key: "utensils", label: "Kitchen & Dishes", color_token: "amber" },
  { icon_key: "shirt", label: "Laundry", color_token: "indigo" },
  { icon_key: "trash-2", label: "Trash & Resets", color_token: "zinc" },
  { icon_key: "heart", label: "Wellness & Habits", color_token: "rose" },
];

const LABEL_BY_ICON: Record<string, string> = {
  "wand-2": "General Tidying",
  shirt: "Laundry",
  utensils: "Kitchen & Dishes",
  bed: "Rest & Recovery",
  "trash-2": "Trash & Resets",
  droplets: "Plants & Greenery",
  leaf: "Plants & Greenery",
  "paw-print": "Pets & Care",
  heart: "Wellness & Habits",
  "book-open": "Learning & Reading",
  scissors: "Creative & Repair",
  "shopping-bag": "Errands & Resets",
  mail: "Digital & Home Lab",
  sun: "Wellness & Habits",
  home: "Home & Upkeep",
  "check-circle-2": "Wellness & Habits",
  star: "General Tidying",
};

const COLOR_BY_ICON: Record<string, TidyCategoryColor> = {
  sparkles: "purple",
  "wand-2": "sky",
  shirt: "indigo",
  utensils: "amber",
  bed: "rose",
  "trash-2": "zinc",
  droplets: "sky",
  leaf: "emerald",
  "paw-print": "orange",
  heart: "rose",
  "book-open": "teal",
  scissors: "purple",
  "shopping-bag": "lime",
  mail: "sky",
  sun: "amber",
  home: "zinc",
  "check-circle-2": "emerald",
  star: "amber",
};

function defaultCategory(iconKey: string, sortOrder: number) {
  const option = TIDY_ICON_OPTIONS.find((entry) => entry.key === iconKey);
  return {
    icon_key: iconKey,
    label: LABEL_BY_ICON[iconKey] ?? option?.label ?? "General Tidying",
    color_token: COLOR_BY_ICON[iconKey] ?? "sky",
    sort_order: sortOrder,
  };
}

export async function fetchOrSeedTidyCategories(
  supabase: SupabaseClient,
  userId: string,
  taskIcons: string[],
): Promise<{ data: TidyCategory[] | null; error: PostgrestError | null; seeded: boolean }> {
  const existing = await supabase
    .from("tidy_categories")
    .select(CATEGORY_SELECT)
    .eq("user_id", userId)
    .order("sort_order")
    .order("label")
    .returns<TidyCategory[]>();

  if (existing.error) {
    logSupabaseError("fetchOrSeedTidyCategories", existing.error);
    return { data: null, error: existing.error, seeded: false };
  }
  if (existing.data?.length) return { data: existing.data, error: null, seeded: false };

  const icons = [...new Set(taskIcons.filter(Boolean))];
  const seedIcons = icons.length
    ? icons
    : DEFAULT_CATEGORIES.map((category) => category.icon_key);
  const rows = seedIcons.map((iconKey, index) => {
    const row = defaultCategory(iconKey, index);
    const fallback = DEFAULT_CATEGORIES.find(
      (category) => category.icon_key === iconKey,
    );
    return {
      user_id: userId,
      ...row,
      ...(fallback
        ? { label: fallback.label, color_token: fallback.color_token }
        : {}),
    };
  });

  const inserted = await supabase
    .from("tidy_categories")
    .upsert(rows, { onConflict: "user_id,icon_key,label" })
    .select(CATEGORY_SELECT)
    .returns<TidyCategory[]>();
  if (inserted.error) {
    logSupabaseError("seedTidyCategories", inserted.error);
    return { data: null, error: inserted.error, seeded: false };
  }
  return { data: inserted.data ?? [], error: null, seeded: true };
}

export async function createTidyCategory(
  supabase: SupabaseClient,
  input: { label: string; icon_key: string; color_token: TidyCategoryColor },
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const maxOrder = await supabase
    .from("tidy_categories")
    .select("sort_order")
    .eq("user_id", user.id)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (maxOrder.error) {
    logSupabaseError("createTidyCategory sort order", maxOrder.error);
    return { data: null, error: maxOrder.error };
  }

  const result = await supabase
    .from("tidy_categories")
    .insert({
      user_id: user.id,
      label: input.label.trim(),
      icon_key: input.icon_key,
      color_token: input.color_token,
      sort_order: (maxOrder.data?.sort_order ?? -1) + 1,
    })
    .select(CATEGORY_SELECT)
    .single()
    .returns<TidyCategory>();
  if (result.error) logSupabaseError("createTidyCategory", result.error);
  return result;
}

export async function editTidyCategory(
  supabase: SupabaseClient,
  category: TidyCategory,
) {
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return { data: null, error: authError };

  const result = await supabase.rpc("edit_tidy_category", {
    p_category_id: category.id,
    p_label: category.label.trim(),
    p_icon_key: category.icon_key,
    p_color_token: category.color_token,
  });
  if (result.error) {
    logSupabaseError("editTidyCategory", result.error);
    return { data: null, error: result.error };
  }
  return { data: result.data as TidyCategory, error: null };
}

export async function syncTidyTaskCategory(
  supabase: SupabaseClient,
  taskId: string,
  categoryId: string,
  taskTitle: string,
) {
  const result = await supabase.rpc("sync_tidy_task_category", {
    p_task_id: taskId,
    p_category_id: categoryId,
    p_task_title: taskTitle,
  });
  if (result.error) logSupabaseError("syncTidyTaskCategory", result.error);
  return result;
}

export async function fetchTidyCategories(supabase: SupabaseClient) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const result = await supabase
    .from("tidy_categories")
    .select(CATEGORY_SELECT)
    .eq("user_id", user.id)
    .order("sort_order")
    .order("label")
    .returns<TidyCategory[]>();

  if (result.error) {
    logSupabaseError("fetchTidyCategories", result.error);
    return { data: null, error: result.error };
  }
  return { data: result.data ?? [], error: null };
}

export const updateTidyCategory = editTidyCategory;

async function reassignWeeklyPlanCategories(
  supabase: SupabaseClient,
  userId: string,
  sourceId: string,
  targetId: string,
) {
  const plans = await supabase
    .from("weekly_plans")
    .select("id, days")
    .eq("user_id", userId);
  if (plans.error) return plans;

  for (const plan of plans.data ?? []) {
    if (!plan.days || typeof plan.days !== "object") continue;
    const days = plan.days as Record<string, unknown>;
    let changed = false;
    const nextDays: Record<string, unknown> = { ...days };
    for (const [dayKey, tasks] of Object.entries(days)) {
      if (!Array.isArray(tasks)) continue;
      const nextTasks = tasks.map((task) => {
        if (!task || typeof task !== "object") return task;
        const row = task as Record<string, unknown>;
        if (row.category_id !== sourceId) return task;
        changed = true;
        return { ...row, category_id: targetId };
      });
      nextDays[dayKey] = nextTasks;
    }
    if (!changed) continue;
    const updated = await supabase
      .from("weekly_plans")
      .update({ days: nextDays, updated_at: new Date().toISOString() })
      .eq("id", plan.id)
      .eq("user_id", userId);
    if (updated.error) return updated;
  }
  return { error: null };
}

export async function mergeTidyCategoryInto(
  supabase: SupabaseClient,
  sourceId: string,
  targetId: string,
) {
  if (sourceId === targetId) {
    return {
      data: null,
      error: {
        message: "Choose a different category to merge into.",
        code: "validation_error",
      } as PostgrestError,
    };
  }

  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const categories = await supabase
    .from("tidy_categories")
    .select(CATEGORY_SELECT)
    .eq("user_id", user.id)
    .in("id", [sourceId, targetId])
    .returns<TidyCategory[]>();
  if (categories.error) {
    logSupabaseError("mergeTidyCategoryInto categories", categories.error);
    return { data: null, error: categories.error };
  }
  const source = categories.data?.find((row) => row.id === sourceId);
  const target = categories.data?.find((row) => row.id === targetId);
  if (!source || !target) {
    return {
      data: null,
      error: {
        message: "Could not find both categories.",
        code: "not_found",
      } as PostgrestError,
    };
  }

  const tasks = await supabase
    .from("tidy_tasks")
    .select("id, title")
    .eq("user_id", user.id)
    .eq("category_id", sourceId);
  if (tasks.error) {
    logSupabaseError("mergeTidyCategoryInto tasks", tasks.error);
    return { data: null, error: tasks.error };
  }

  for (const task of tasks.data ?? []) {
    const synced = await syncTidyTaskCategory(
      supabase,
      task.id,
      targetId,
      task.title,
    );
    if (synced.error) return { data: null, error: synced.error };
  }

  const homeLab = await supabase
    .from("home_lab_items")
    .update({ tidy_category_id: targetId })
    .eq("user_id", user.id)
    .eq("tidy_category_id", sourceId);
  if (homeLab.error) {
    logSupabaseError("mergeTidyCategoryInto home_lab", homeLab.error);
    return { data: null, error: homeLab.error };
  }

  const weeklyTaskIds: string[] = [];
  const weeklyTitles: string[] = [];
  const plansBefore = await supabase
    .from("weekly_plans")
    .select("days")
    .eq("user_id", user.id);
  if (plansBefore.error) {
    logSupabaseError("mergeTidyCategoryInto weekly plans", plansBefore.error);
    return { data: null, error: plansBefore.error };
  }
  for (const plan of plansBefore.data ?? []) {
    if (!plan.days || typeof plan.days !== "object") continue;
    for (const dayTasks of Object.values(plan.days as Record<string, unknown>)) {
      if (!Array.isArray(dayTasks)) continue;
      for (const task of dayTasks) {
        if (!task || typeof task !== "object") continue;
        const row = task as Record<string, unknown>;
        if (row.category_id !== sourceId) continue;
        if (typeof row.id === "string" && row.id) weeklyTaskIds.push(row.id);
        if (typeof row.text === "string" && row.text.trim()) {
          weeklyTitles.push(row.text.trim());
        }
      }
    }
  }

  const homeLabBefore = await supabase
    .from("home_lab_items")
    .select("id, title")
    .eq("user_id", user.id)
    .eq("tidy_category_id", sourceId);
  if (homeLabBefore.error) {
    logSupabaseError("mergeTidyCategoryInto home_lab titles", homeLabBefore.error);
    return { data: null, error: homeLabBefore.error };
  }

  const weekly = await reassignWeeklyPlanCategories(
    supabase,
    user.id,
    sourceId,
    targetId,
  );
  if (weekly.error) return { data: null, error: weekly.error };

  const taskIds = (tasks.data ?? []).map((task) => task.id);
  const taskTitles = (tasks.data ?? []).map((task) => task.title);
  const homeLabIds = (homeLabBefore.data ?? []).map((row) => row.id);
  const homeLabTitles = (homeLabBefore.data ?? [])
    .map((row) => row.title)
    .filter((title) => title.trim());

  const pointSync = await syncTidyPointLogCategory(supabase, {
    category: target,
    taskTitle: "",
    taskIds,
    taskTitles: [...taskTitles, ...weeklyTitles, ...homeLabTitles],
    homeLabItemIds: homeLabIds,
    weeklyTaskIds,
  });
  if (pointSync.error) return { data: null, error: pointSync.error };

  const orphanedLogs = await supabase
    .from("tidy_point_logs")
    .update({
      category_id: targetId,
      category_label: target.label,
      icon_key: target.icon_key,
      color_token: target.color_token,
    })
    .eq("user_id", user.id)
    .eq("category_id", sourceId);
  if (orphanedLogs.error) {
    logSupabaseError("mergeTidyCategoryInto point logs", orphanedLogs.error);
    return { data: null, error: orphanedLogs.error };
  }

  const deleted = await supabase
    .from("tidy_categories")
    .delete()
    .eq("user_id", user.id)
    .eq("id", sourceId);
  if (deleted.error) {
    logSupabaseError("mergeTidyCategoryInto delete", deleted.error);
    return { data: null, error: deleted.error };
  }

  return { data: target, error: null };
}

export async function deleteTidyCategory(
  supabase: SupabaseClient,
  categoryId: string,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };

  const usage = await supabase
    .from("tidy_tasks")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("category_id", categoryId);
  if (usage.error) {
    logSupabaseError("deleteTidyCategory usage", usage.error);
    return { error: usage.error };
  }
  if ((usage.count ?? 0) > 0) {
    return {
      error: {
        message: "Merge this category into another before deleting it.",
        code: "category_in_use",
      } as PostgrestError,
    };
  }

  const deleted = await supabase
    .from("tidy_categories")
    .delete()
    .eq("user_id", user.id)
    .eq("id", categoryId);
  if (deleted.error) {
    logSupabaseError("deleteTidyCategory", deleted.error);
    return { error: deleted.error };
  }
  return { error: null };
}

export async function syncTidyPointLogCategory(
  supabase: SupabaseClient,
  input: {
    category: TidyCategory;
    taskTitle: string;
    taskIds?: string[];
    taskTitles?: string[];
    homeLabItemIds?: string[];
    weeklyTaskId?: string;
    weeklyTaskIds?: string[];
    homeLabItemId?: string;
  },
) {
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) {
    return {
      error: authError
        ? ({ message: authError.message, code: authError.name } as PostgrestError)
        : null,
    };
  }
  const result = await supabase.rpc("sync_tidy_point_log_category", {
    p_user_id: auth.user.id,
    p_category_id: input.category.id,
    p_label: input.category.label,
    p_icon_key: input.category.icon_key,
    p_color_token: input.category.color_token,
    p_task_ids: input.taskIds ?? [],
    p_weekly_task_ids: [
      ...(input.weeklyTaskIds ?? []),
      ...(input.weeklyTaskId ? [input.weeklyTaskId] : []),
    ],
    p_home_lab_item_ids: [
      ...(input.homeLabItemIds ?? []),
      ...(input.homeLabItemId ? [input.homeLabItemId] : []),
    ],
    p_task_titles: [
      ...(input.taskTitles ?? []),
      ...(input.taskTitle.trim() ? [input.taskTitle.trim()] : []),
    ],
  });
  if (result.error) logSupabaseError("syncTidyPointLogCategory", result.error);
  return result;
}
