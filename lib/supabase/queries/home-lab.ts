import type { SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "../errors";
import { requireAuthUser } from "../require-auth-user";
import { insertTidyPointLog } from "../tidy-point-log";
import { syncTidyPointLogCategory } from "./tidy-categories";
import type { TidyCategory } from "../types/tidy-category";
import type { HomeLabItem, UpsertHomeLabItemInput } from "../types/home-lab";

const HOME_LAB_SELECT =
  "id, user_id, title, category, tidy_category_id, friction_level, status, reward_points, pain_points, hypothesis, supplies, solution_notes, image_url, after_image_url, points_awarded, solved_at, created_at, updated_at";

export async function fetchHomeLabItems(supabase: SupabaseClient) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: [] as HomeLabItem[], error: authError };

  const result = await supabase
    .from("home_lab_items")
    .select(HOME_LAB_SELECT)
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
    .returns<HomeLabItem[]>();

  if (result.error) logSupabaseError("fetchHomeLabItems", result.error);
  return result;
}

async function reverseHomeLabPayout(supabase: SupabaseClient, userId: string, itemId: string) {
  const result = await supabase
    .from("tidy_point_logs")
    .delete()
    .eq("user_id", userId)
    .eq("kind", "home_lab")
    .eq("home_lab_item_id", itemId);
  if (result.error) logSupabaseError("reverseHomeLabPayout", result.error);
  return result.error;
}

export async function upsertHomeLabItem(
  supabase: SupabaseClient,
  input: UpsertHomeLabItemInput,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, awarded: 0, error: authError };

  let existing: HomeLabItem | null = null;
  if (input.id) {
    const existingRes = await supabase
      .from("home_lab_items")
      .select(HOME_LAB_SELECT)
      .eq("id", input.id)
      .eq("user_id", user.id)
      .maybeSingle()
      .returns<HomeLabItem>();
    if (existingRes.error) return { data: null, awarded: 0, error: existingRes.error };
    existing = existingRes.data;
  }

  const now = new Date().toISOString();
  const enteringSolved = input.status === "solved" && !existing?.points_awarded;
  const leavingSolved = Boolean(existing?.points_awarded) && input.status !== "solved";

  if (leavingSolved) {
    const reverseError = await reverseHomeLabPayout(supabase, user.id, existing!.id);
    if (reverseError) return { data: null, awarded: 0, error: reverseError };
  }

  const payload = {
    user_id: user.id,
    title: input.title.trim(),
    category: input.category,
    friction_level: input.friction_level,
    status: input.status,
    reward_points: Math.max(0, Math.floor(input.reward_points)),
    pain_points: input.pain_points?.trim() || null,
    hypothesis: input.hypothesis?.trim() || null,
    supplies: input.supplies?.trim() || null,
    solution_notes: input.solution_notes?.trim() || null,
    image_url: input.image_url?.trim() || null,
    after_image_url: input.after_image_url?.trim() || null,
    tidy_category_id: input.tidy_category_id ?? null,
    points_awarded: input.status === "solved" ? Boolean(existing?.points_awarded && !leavingSolved) : false,
    solved_at: input.status === "solved" ? (existing?.solved_at ?? now) : null,
    updated_at: now,
  };

  const result = input.id
    ? await supabase
        .from("home_lab_items")
        .update(payload)
        .eq("id", input.id)
        .eq("user_id", user.id)
        .select(HOME_LAB_SELECT)
        .single()
        .returns<HomeLabItem>()
    : await supabase
        .from("home_lab_items")
        .insert(payload)
        .select(HOME_LAB_SELECT)
        .single()
        .returns<HomeLabItem>();

  if (result.error) {
    logSupabaseError("upsertHomeLabItem", result.error);
    return { data: null, awarded: 0, error: result.error };
  }

  const item = result.data;
  if (input.tidy_category_id) {
    const category = await supabase
      .from("tidy_categories")
      .select("id, user_id, icon_key, label, color_token, sort_order")
      .eq("id", input.tidy_category_id)
      .eq("user_id", user.id)
      .maybeSingle()
      .returns<TidyCategory>();
    if (category.error) {
      logSupabaseError("upsertHomeLabItem category", category.error);
      return { data: null, awarded: 0, error: category.error };
    }
    if (!category.data) {
      return {
        data: null,
        awarded: 0,
        error: { message: "Selected icon category was not found.", code: "category_not_found" },
      };
    }
    const logs = await syncTidyPointLogCategory(supabase, {
      category: category.data,
      taskTitle: item.title,
      homeLabItemId: item.id,
    });
    if (logs.error) {
      return { data: null, awarded: 0, error: logs.error };
    }
  }
  let awarded = 0;
  if (enteringSolved && item.reward_points > 0) {
    const logRes = await insertTidyPointLog(supabase, {
      user_id: user.id,
      points: item.reward_points,
      kind: "home_lab",
      home_lab_item_id: item.id,
      category_id: item.tidy_category_id,
      task_title: item.title,
      reason: `Home Lab Solved: ${item.title}`,
      created_at: now,
    });
    if (logRes.error) return { data: null, awarded: 0, error: logRes.error };

    const markRes = await supabase
      .from("home_lab_items")
      .update({ points_awarded: true, solved_at: now, updated_at: now })
      .eq("id", item.id)
      .eq("user_id", user.id)
      .select(HOME_LAB_SELECT)
      .single()
      .returns<HomeLabItem>();
    if (markRes.error) {
      logSupabaseError("upsertHomeLabItem mark awarded", markRes.error);
      return { data: null, awarded: 0, error: markRes.error };
    }
    awarded = item.reward_points;
    return { data: markRes.data, awarded, error: null };
  }

  return { data: item, awarded, error: null };
}

export async function deleteHomeLabItem(supabase: SupabaseClient, item: HomeLabItem) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };

  if (item.points_awarded) {
    const reverseError = await reverseHomeLabPayout(supabase, user.id, item.id);
    if (reverseError) return { error: reverseError };
  }

  const result = await supabase
    .from("home_lab_items")
    .delete()
    .eq("id", item.id)
    .eq("user_id", user.id);
  if (result.error) logSupabaseError("deleteHomeLabItem", result.error);
  return result;
}
