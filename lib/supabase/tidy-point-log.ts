import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "./errors";
import type { TidyPointLogKind } from "./types/tidy";

export type InsertTidyPointLogInput = {
  user_id: string;
  points: number;
  kind: TidyPointLogKind;
  task_id?: string | null;
  quick_task_id?: string | null;
  tidy_task_id?: string | null;
  reward_id?: string | null;
  step_id?: string | null;
  vault_item_id?: string | null;
  weekly_task_id?: string | null;
  habit_id?: string | null;
  gratitude_entry_id?: string | null;
  home_lab_item_id?: string | null;
  ledger_win_id?: string | null;
  annual_goal_id?: string | null;
  library_book_id?: string | null;
  category_id?: string | null;
  category_label?: string | null;
  icon_key?: string | null;
  color_token?: string | null;
  task_title?: string | null;
  apothecary_ritual_date?: string | null;
  kitchen_pantry_item_id?: string | null;
  kitchen_recipe_id?: string | null;
  ledger_payoff_payment_id?: string | null;
  ledger_payoff_milestone_id?: string | null;
  persist_reason?: boolean;
  note?: string | null;
  reason?: string | null;
  /** Override ledger timestamp (e.g. local noon on a past day). */
  created_at?: string;
};

/** Signed ledger row — `points` and `delta` always match. */
export function tidyPointLogPayload(input: InsertTidyPointLogInput) {
  const signed = Math.trunc(input.points);
  const row: Record<string, unknown> = {
    user_id: input.user_id,
    points: signed,
    delta: signed,
    kind: input.kind,
    task_id: input.task_id ?? null,
    quick_task_id: input.quick_task_id ?? input.tidy_task_id ?? input.task_id ?? null,
    tidy_task_id: input.tidy_task_id ?? input.task_id ?? null,
    reward_id: input.reward_id ?? null,
    step_id: input.step_id ?? null,
    vault_item_id: input.vault_item_id ?? null,
    weekly_task_id: input.weekly_task_id ?? null,
    habit_id: input.habit_id ?? null,
    gratitude_entry_id: input.gratitude_entry_id ?? null,
    home_lab_item_id: input.home_lab_item_id ?? null,
    category_id: input.category_id ?? null,
    category_label: input.category_label ?? null,
    icon_key: input.icon_key ?? null,
    color_token: input.color_token ?? null,
    task_title: input.task_title?.trim() || null,
    note: input.note?.trim() || input.reason?.trim() || null,
  };
  if (input.ledger_win_id) {
    row.ledger_win_id = input.ledger_win_id;
  }
  if (input.annual_goal_id) {
    row.annual_goal_id = input.annual_goal_id;
  }
  if (input.library_book_id) {
    row.library_book_id = input.library_book_id;
  }
  if (input.apothecary_ritual_date) {
    row.apothecary_ritual_date = input.apothecary_ritual_date;
  }
  if (input.kitchen_pantry_item_id) {
    row.kitchen_pantry_item_id = input.kitchen_pantry_item_id;
  }
  if (input.kitchen_recipe_id) {
    row.kitchen_recipe_id = input.kitchen_recipe_id;
  }
  if (input.ledger_payoff_payment_id) {
    row.ledger_payoff_payment_id = input.ledger_payoff_payment_id;
  }
  if (input.ledger_payoff_milestone_id) {
    row.ledger_payoff_milestone_id = input.ledger_payoff_milestone_id;
  }
  if (input.persist_reason) {
    row.reason = input.reason?.trim() || null;
  }
  if (input.created_at) {
    row.created_at = input.created_at;
  }
  return row;
}

export async function insertTidyPointLog(
  supabase: SupabaseClient,
  input: InsertTidyPointLogInput,
) {
  let enrichedInput = input;
  if (
    input.category_id &&
    (!input.category_label || !input.icon_key || !input.color_token)
  ) {
    const category = await supabase
      .from("tidy_categories")
      .select("id, label, icon_key, color_token")
      .eq("id", input.category_id)
      .eq("user_id", input.user_id)
      .maybeSingle();
    if (category.error) {
      logSupabaseError("insertTidyPointLog category", category.error);
      return { data: null, error: category.error };
    }
    if (!category.data) {
      return {
        data: null,
        error: {
          message: "Selected icon category was not found.",
          code: "category_not_found",
        } as PostgrestError,
      };
    }
    enrichedInput = {
      ...input,
      category_label: category.data.label,
      icon_key: category.data.icon_key,
      color_token: category.data.color_token,
    };
  }
  const payload = tidyPointLogPayload(enrichedInput);
  const result = await supabase.from("tidy_point_logs").insert(payload);
  if (result.error) {
    logSupabaseError("insertTidyPointLog", result.error);
  }
  return result;
}

export function pointLogRowAmount(row: {
  delta?: number | null;
  points?: number | null;
}): number {
  const raw = row.delta ?? row.points ?? 0;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}