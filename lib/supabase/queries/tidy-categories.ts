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

export async function syncTidyPointLogCategory(
  supabase: SupabaseClient,
  input: {
    category: TidyCategory;
    taskTitle: string;
    taskIds?: string[];
    taskTitles?: string[];
    homeLabItemIds?: string[];
    weeklyTaskId?: string;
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
    p_weekly_task_ids: input.weeklyTaskId ? [input.weeklyTaskId] : [],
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
