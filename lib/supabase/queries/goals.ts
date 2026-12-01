import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "@/lib/supabase/errors";
import { todayLocalDateIso } from "@/lib/tidy/backdate-dates";
import { insertTidyPointLog } from "@/lib/supabase/tidy-point-log";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import {
  GOAL_CATEGORIES,
  type AnnualGoal,
  type GoalCategory,
  type GoalSnapshot,
  type GoalYear,
  type SaveAnnualGoalInput,
} from "@/lib/supabase/types/goals";

const GOAL_YEAR_SELECT =
  "id, user_id, year, word_of_year, intention, created_at, updated_at";
const ANNUAL_GOAL_SELECT =
  "id, user_id, year, goal_number, title, category, is_completed, completed_at, reward_points, points_awarded, memory_notes, photo_urls, photo_captions, created_at, updated_at";

function authError(error: Error | null): PostgrestError | null {
  return error
    ? ({ message: error.message, code: error.name } as PostgrestError)
    : null;
}

function report<T>(action: string, error: PostgrestError) {
  logSupabaseError(action, error);
  return { data: null as T | null, error };
}

function normalizeGoalYear(row: Record<string, unknown>): GoalYear {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    year: Number(row.year),
    word_of_year: (row.word_of_year as string | null) ?? null,
    intention: (row.intention as string | null) ?? null,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

function normalizeAnnualGoal(row: Record<string, unknown>): AnnualGoal {
  const photoUrls = Array.isArray(row.photo_urls)
    ? row.photo_urls.filter((value): value is string => typeof value === "string").slice(0, 4)
    : [];
  const photoCaptions = Array.isArray(row.photo_captions)
    ? row.photo_captions.filter((value): value is string => typeof value === "string")
    : [];
  while (photoCaptions.length < photoUrls.length) photoCaptions.push("");
  const category = GOAL_CATEGORIES.includes(row.category as GoalCategory)
    ? (row.category as GoalCategory)
    : "Personal";

  return {
    id: row.id as string,
    user_id: row.user_id as string,
    year: Number(row.year),
    goal_number: Number(row.goal_number),
    title: (row.title as string | null) ?? "",
    category,
    is_completed: Boolean(row.is_completed),
    completed_at: (row.completed_at as string | null) ?? null,
    reward_points: Number(row.reward_points ?? 0),
    points_awarded: Boolean(row.points_awarded),
    memory_notes: (row.memory_notes as string | null) ?? null,
    photo_urls: photoUrls,
    photo_captions: photoCaptions.slice(0, photoUrls.length),
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

export async function fetchGoalSnapshot(
  supabase: SupabaseClient,
  year: number,
): Promise<{ data: GoalSnapshot | null; error: PostgrestError | null }> {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const [yearResult, goalsResult] = await Promise.all([
    supabase
      .from("goal_years")
      .select(GOAL_YEAR_SELECT)
      .eq("user_id", user.id)
      .eq("year", year)
      .maybeSingle()
      .returns<Record<string, unknown> | null>(),
    supabase
      .from("annual_goals")
      .select(ANNUAL_GOAL_SELECT)
      .eq("user_id", user.id)
      .eq("year", year)
      .order("goal_number", { ascending: true })
      .returns<Record<string, unknown>[]>(),
  ]);

  if (yearResult.error) return report("fetchGoalSnapshot year", yearResult.error);
  if (goalsResult.error) return report("fetchGoalSnapshot goals", goalsResult.error);

  return {
    data: {
      year,
      yearPlaque: yearResult.data ? normalizeGoalYear(yearResult.data) : null,
      goals: (goalsResult.data ?? []).map(normalizeAnnualGoal),
    },
    error: null,
  };
}

export async function saveGoalYear(
  supabase: SupabaseClient,
  input: { year: number; word_of_year: string | null; intention: string | null },
): Promise<{ data: GoalYear | null; error: PostgrestError | null }> {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const result = await supabase
    .from("goal_years")
    .upsert(
      {
        user_id: user.id,
        year: input.year,
        word_of_year: input.word_of_year?.trim() || null,
        intention: input.intention?.trim() || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,year" },
    )
    .select(GOAL_YEAR_SELECT)
    .single()
    .returns<Record<string, unknown>>();

  if (result.error) return report("saveGoalYear", result.error);
  return { data: normalizeGoalYear(result.data), error: null };
}

export async function initializeGoalSlots(
  supabase: SupabaseClient,
  year: number,
): Promise<{ data: AnnualGoal[] | null; error: PostgrestError | null }> {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const existing = await supabase
    .from("annual_goals")
    .select("id")
    .eq("user_id", user.id)
    .eq("year", year)
    .limit(1);
  if (existing.error) return report("initializeGoalSlots check", existing.error);
  if (existing.data?.length) {
    return {
      data: null,
      error: {
        message: "Goal slots can only be initialized when this year has no goals.",
        code: "goals_exist",
      } as PostgrestError,
    };
  }

  const result = await supabase
    .from("annual_goals")
    .insert(
      Array.from({ length: 30 }, (_, index) => ({
        user_id: user.id,
        year,
        goal_number: index + 1,
        title: "",
        category: "Personal",
        reward_points: 50,
        is_completed: false,
        points_awarded: false,
      })),
    )
    .select(ANNUAL_GOAL_SELECT)
    .returns<Record<string, unknown>[]>();
  if (result.error) return report("initializeGoalSlots", result.error);
  return {
    data: (result.data ?? [])
      .map(normalizeAnnualGoal)
      .sort((a, b) => a.goal_number - b.goal_number),
    error: null,
  };
}

export async function createAnnualGoal(
  supabase: SupabaseClient,
  year: number,
): Promise<{ data: AnnualGoal | null; error: PostgrestError | null }> {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const lastResult = await supabase
    .from("annual_goals")
    .select("goal_number")
    .eq("user_id", user.id)
    .eq("year", year)
    .order("goal_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lastResult.error) return report("createAnnualGoal next number", lastResult.error);
  const goalNumber = Number(lastResult.data?.goal_number ?? 0) + 1;
  const result = await supabase
    .from("annual_goals")
    .insert({
      user_id: user.id,
      year,
      goal_number: goalNumber,
      title: "",
      category: "Personal",
      reward_points: 50,
      is_completed: false,
      points_awarded: false,
    })
    .select(ANNUAL_GOAL_SELECT)
    .single()
    .returns<Record<string, unknown>>();
  if (result.error) return report("createAnnualGoal", result.error);
  return { data: normalizeAnnualGoal(result.data), error: null };
}

export type SaveAnnualGoalResult = {
  goal: AnnualGoal;
  pointsChanged: boolean;
};

export async function saveAnnualGoal(
  supabase: SupabaseClient,
  input: SaveAnnualGoalInput,
): Promise<{ data: SaveAnnualGoalResult | null; error: PostgrestError | null }> {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };
  const userId = user.id;
  if (!input.title.trim()) {
    return {
      data: null,
      error: {
        message: "Goal title is required.",
        code: "validation_error",
      } as PostgrestError,
    };
  }
  if (
    !Number.isInteger(input.goal_number) ||
    input.goal_number < 1 ||
    !Number.isInteger(input.reward_points) ||
    input.reward_points < 0
  ) {
    return {
      data: null,
      error: {
        message: "Goal number and reward points must be valid whole numbers.",
        code: "validation_error",
      } as PostgrestError,
    };
  }

  let existing: AnnualGoal | null = null;
  if (input.id) {
    const fetchResult = await supabase
      .from("annual_goals")
      .select(ANNUAL_GOAL_SELECT)
      .eq("id", input.id)
      .eq("user_id", userId)
      .single()
      .returns<Record<string, unknown>>();
    if (fetchResult.error) return report("saveAnnualGoal fetch", fetchResult.error);
    existing = normalizeAnnualGoal(fetchResult.data);
  }

  const payload = {
    user_id: userId,
    year: input.year,
    goal_number: input.goal_number,
    title: input.title.trim(),
    category: input.category,
    is_completed: input.is_completed,
    completed_at: input.is_completed
      ? input.completed_at || todayLocalDateIso()
      : null,
    reward_points: Math.max(0, Math.trunc(input.reward_points)),
    points_awarded: existing?.points_awarded ?? false,
    memory_notes: input.memory_notes?.trim() || null,
    photo_urls: input.photo_urls.slice(0, 4),
    photo_captions: input.photo_urls
      .slice(0, 4)
      .map((_, index) => input.photo_captions[index]?.trim() || ""),
    updated_at: new Date().toISOString(),
  };

  const saveResult = input.id
    ? await supabase
        .from("annual_goals")
        .update(payload)
        .eq("id", input.id)
        .eq("user_id", userId)
        .select(ANNUAL_GOAL_SELECT)
        .single()
        .returns<Record<string, unknown>>()
    : await supabase
        .from("annual_goals")
        .insert(payload)
        .select(ANNUAL_GOAL_SELECT)
        .single()
        .returns<Record<string, unknown>>();
  if (saveResult.error) return report("saveAnnualGoal", saveResult.error);

  let goal = normalizeAnnualGoal(saveResult.data);
  const shouldAward =
    input.is_completed &&
    !goal.points_awarded &&
    payload.reward_points > 0 &&
    (!existing || !existing.is_completed);
  const shouldReverse = Boolean(existing?.points_awarded && !input.is_completed);

  async function restorePreviousCompletion() {
    if (!existing) {
      const { error } = await supabase
        .from("annual_goals")
        .delete()
        .eq("id", goal.id)
        .eq("user_id", userId);
      if (error) logSupabaseError("saveAnnualGoal rollback new goal", error);
      return;
    }
    const { error } = await supabase
      .from("annual_goals")
      .update({
        is_completed: existing.is_completed,
        completed_at: existing.completed_at,
        points_awarded: existing.points_awarded,
        updated_at: new Date().toISOString(),
      })
      .eq("id", goal.id)
      .eq("user_id", userId);
    if (error) logSupabaseError("saveAnnualGoal rollback completion", error);
  }

  if (shouldAward) {
    const reason = `${input.year} Goal #${input.goal_number}: ${input.title.trim()}`;
    const logResult = await insertTidyPointLog(supabase, {
      user_id: userId,
      points: payload.reward_points,
      kind: "annual_goal",
      annual_goal_id: goal.id,
      reason,
      persist_reason: true,
    });
    if (logResult.error) {
      await restorePreviousCompletion();
      return { data: null, error: logResult.error };
    }

    const flagResult = await supabase
      .from("annual_goals")
      .update({ points_awarded: true, updated_at: new Date().toISOString() })
      .eq("id", goal.id)
      .eq("user_id", userId)
      .select(ANNUAL_GOAL_SELECT)
      .single()
      .returns<Record<string, unknown>>();
    if (flagResult.error) {
      const rollbackLog = await supabase
        .from("tidy_point_logs")
        .delete()
        .eq("user_id", userId)
        .eq("annual_goal_id", goal.id)
        .eq("kind", "annual_goal");
      if (rollbackLog.error) {
        logSupabaseError("saveAnnualGoal rollback point log", rollbackLog.error);
      }
      await restorePreviousCompletion();
      return { data: null, error: flagResult.error };
    }
    goal = normalizeAnnualGoal(flagResult.data);
    return { data: { goal, pointsChanged: true }, error: null };
  }

  if (shouldReverse) {
    const clearFlag = await supabase
      .from("annual_goals")
      .update({ points_awarded: false, updated_at: new Date().toISOString() })
      .eq("id", goal.id)
      .eq("user_id", userId);
    if (clearFlag.error) {
      await restorePreviousCompletion();
      return report("saveAnnualGoal clear award flag", clearFlag.error);
    }

    const logDelete = await supabase
      .from("tidy_point_logs")
      .delete()
      .eq("user_id", userId)
      .eq("annual_goal_id", goal.id)
      .eq("kind", "annual_goal");
    if (logDelete.error) {
      logSupabaseError("saveAnnualGoal reverse point log", logDelete.error);
      await restorePreviousCompletion();
      return { data: null, error: logDelete.error };
    }
    goal = { ...goal, points_awarded: false };
    return { data: { goal, pointsChanged: true }, error: null };
  }

  return {
    data: {
      goal,
      pointsChanged: false,
    },
    error: null,
  };
}
