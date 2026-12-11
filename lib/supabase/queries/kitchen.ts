import type { AuthError, PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "@/lib/supabase/errors";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import { insertTidyPointLog } from "@/lib/supabase/tidy-point-log";
import type {
  AddKitchenPantryItemInput,
  KitchenPantryItem,
  KitchenPantryLocation,
  KitchenRecipe,
  KitchenSnapshot,
  UpsertKitchenRecipeInput,
} from "@/lib/supabase/types/kitchen";

const PANTRY_SELECT =
  "id, user_id, name, note, location, reward_points, is_used_up, used_up_at, created_at, updated_at";

const RECIPE_SELECT =
  "id, user_id, paprika_uid, paprika_hash, title, categories, ingredients_text, directions_text, prep_time, cook_time, source_url, photo_url, is_spotlight, is_cooked, cooked_at, reward_points, synced_at, created_at, updated_at";

const PANTRY_LOCATIONS: KitchenPantryLocation[] = [
  "Pantry",
  "Fridge",
  "Freezer",
  "Spice Rack",
];

function normalizeCategories(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string").map((s) => s.trim()).filter(Boolean);
}

export async function fetchKitchenSnapshot(supabase: SupabaseClient): Promise<{
  data: KitchenSnapshot | null;
  error: PostgrestError | AuthError | null;
}> {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const [pantryResult, recipesResult] = await Promise.all([
    supabase
      .from("kitchen_pantry_items")
      .select(PANTRY_SELECT)
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("kitchen_recipes")
      .select(RECIPE_SELECT)
      .eq("user_id", user.id)
      .eq("is_spotlight", true)
      .order("synced_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false }),
  ]);

  const error = pantryResult.error ?? recipesResult.error;
  if (error) {
    logSupabaseError("fetchKitchenSnapshot", error);
    return { data: null, error };
  }

  const recipes = (recipesResult.data ?? []) as KitchenRecipe[];
  const syncedTimes = recipes
    .map((r) => r.synced_at)
    .filter((t): t is string => Boolean(t))
  const lastSyncedAt =
    syncedTimes.length > 0
      ? syncedTimes.reduce((latest, t) => (Date.parse(t) > Date.parse(latest) ? t : latest))
      : null;

  return {
    data: {
      pantryItems: (pantryResult.data ?? []) as KitchenPantryItem[],
      recipes,
      lastSyncedAt,
    },
    error: null,
  };
}

async function reverseKitchenPantryPayout(
  supabase: SupabaseClient,
  userId: string,
  itemId: string,
) {
  const result = await supabase
    .from("tidy_point_logs")
    .delete()
    .eq("user_id", userId)
    .eq("kind", "kitchen_pantry")
    .eq("kitchen_pantry_item_id", itemId);
  if (result.error) logSupabaseError("reverseKitchenPantryPayout", result.error);
  return result.error;
}

async function reverseKitchenRecipePayout(
  supabase: SupabaseClient,
  userId: string,
  recipeId: string,
) {
  const result = await supabase
    .from("tidy_point_logs")
    .delete()
    .eq("user_id", userId)
    .eq("kind", "kitchen_recipe")
    .eq("kitchen_recipe_id", recipeId);
  if (result.error) logSupabaseError("reverseKitchenRecipePayout", result.error);
  return result.error;
}

export async function addKitchenPantryItem(
  supabase: SupabaseClient,
  input: AddKitchenPantryItemInput,
): Promise<{ data: KitchenPantryItem | null; error: PostgrestError | AuthError | null }> {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const name = input.name.trim();
  if (!name) {
    return {
      data: null,
      error: { message: "Item name is required.", code: "validation_error" } as PostgrestError,
    };
  }

  const location = PANTRY_LOCATIONS.includes(input.location as KitchenPantryLocation)
    ? (input.location as KitchenPantryLocation)
    : "Pantry";

  const result = await supabase
    .from("kitchen_pantry_items")
    .insert({
      user_id: user.id,
      name,
      note: input.note?.trim() || null,
      location,
      reward_points: Math.max(0, Math.floor(input.reward_points ?? 10)),
    })
    .select(PANTRY_SELECT)
    .single();

  if (result.error) logSupabaseError("addKitchenPantryItem", result.error);
  return { data: result.data as KitchenPantryItem | null, error: result.error };
}

export async function addKitchenPantryItemsBatch(
  supabase: SupabaseClient,
  names: string[],
  location: KitchenPantryLocation = "Pantry",
): Promise<{ data: KitchenPantryItem[]; error: PostgrestError | AuthError | null }> {
  const trimmed = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  if (trimmed.length === 0) return { data: [], error: null };

  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: [], error: authError };

  const payload = trimmed.map((name) => ({
    user_id: user.id,
    name,
    location,
    reward_points: 10,
  }));

  const result = await supabase.from("kitchen_pantry_items").insert(payload).select(PANTRY_SELECT);
  if (result.error) logSupabaseError("addKitchenPantryItemsBatch", result.error);
  return { data: (result.data ?? []) as KitchenPantryItem[], error: result.error };
}

export async function toggleKitchenPantryUsedUp(
  supabase: SupabaseClient,
  itemId: string,
  usedUp: boolean,
): Promise<{ data: KitchenPantryItem | null; awarded: number; error: PostgrestError | AuthError | null }> {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, awarded: 0, error: authError };

  const existing = await supabase
    .from("kitchen_pantry_items")
    .select(PANTRY_SELECT)
    .eq("id", itemId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (existing.error || !existing.data) {
    return {
      data: null,
      awarded: 0,
      error: existing.error ?? ({ message: "Pantry item not found.", code: "not_found" } as PostgrestError),
    };
  }

  const item = existing.data as KitchenPantryItem;
  const now = new Date().toISOString();

  if (usedUp && !item.is_used_up) {
    const logRes = await insertTidyPointLog(supabase, {
      user_id: user.id,
      points: item.reward_points,
      kind: "kitchen_pantry",
      kitchen_pantry_item_id: item.id,
      task_title: item.name,
      reason: `Pantry used up: ${item.name}`,
      persist_reason: true,
      created_at: now,
    });
    if (logRes.error) return { data: null, awarded: 0, error: logRes.error };
  } else if (!usedUp && item.is_used_up) {
    const reverseError = await reverseKitchenPantryPayout(supabase, user.id, item.id);
    if (reverseError) return { data: null, awarded: 0, error: reverseError };
  } else {
    return { data: item, awarded: 0, error: null };
  }

  const update = await supabase
    .from("kitchen_pantry_items")
    .update({
      is_used_up: usedUp,
      used_up_at: usedUp ? now : null,
      updated_at: now,
    })
    .eq("id", item.id)
    .eq("user_id", user.id)
    .select(PANTRY_SELECT)
    .single();

  if (update.error) {
    logSupabaseError("toggleKitchenPantryUsedUp", update.error);
    return { data: null, awarded: 0, error: update.error };
  }

  return {
    data: update.data as KitchenPantryItem,
    awarded: usedUp ? item.reward_points : -item.reward_points,
    error: null,
  };
}

export async function deleteKitchenPantryItem(
  supabase: SupabaseClient,
  itemId: string,
): Promise<{ error: PostgrestError | AuthError | null }> {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };

  await reverseKitchenPantryPayout(supabase, user.id, itemId);

  const result = await supabase
    .from("kitchen_pantry_items")
    .delete()
    .eq("id", itemId)
    .eq("user_id", user.id);
  if (result.error) logSupabaseError("deleteKitchenPantryItem", result.error);
  return { error: result.error };
}

export async function upsertKitchenRecipesFromSync(
  supabase: SupabaseClient,
  rows: UpsertKitchenRecipeInput[],
  syncedAt: string,
): Promise<{ data: KitchenRecipe[]; error: PostgrestError | AuthError | null }> {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: [], error: authError };
  if (rows.length === 0) return { data: [], error: null };

  const payload = rows.map((row) => ({
    user_id: user.id,
    paprika_uid: row.paprika_uid ?? null,
    title: row.title.trim(),
    categories: normalizeCategories(row.categories),
    ingredients_text: row.ingredients_text?.trim() || null,
    directions_text: row.directions_text?.trim() || null,
    prep_time: row.prep_time?.trim() || null,
    cook_time: row.cook_time?.trim() || null,
    source_url: row.source_url?.trim() || null,
    photo_url: row.photo_url?.trim() || null,
    is_spotlight: row.is_spotlight !== false,
    reward_points: Math.max(0, Math.floor(row.reward_points ?? 25)),
    synced_at: row.synced_at ?? syncedAt,
    updated_at: syncedAt,
  }));

  const withUid = payload.filter((p) => p.paprika_uid);
  if (withUid.length === 0) return { data: [], error: null };

  const result = await supabase
    .from("kitchen_recipes")
    .upsert(withUid, { onConflict: "user_id,paprika_uid" })
    .select(RECIPE_SELECT);

  if (result.error) logSupabaseError("upsertKitchenRecipesFromSync", result.error);
  return { data: (result.data ?? []) as KitchenRecipe[], error: result.error };
}

export async function addManualKitchenRecipe(
  supabase: SupabaseClient,
  input: UpsertKitchenRecipeInput,
): Promise<{ data: KitchenRecipe | null; error: PostgrestError | AuthError | null }> {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const title = input.title.trim();
  if (!title) {
    return {
      data: null,
      error: { message: "Recipe title is required.", code: "validation_error" } as PostgrestError,
    };
  }

  const now = new Date().toISOString();
  const result = await supabase
    .from("kitchen_recipes")
    .insert({
      user_id: user.id,
      paprika_uid: input.paprika_uid ?? null,
      title,
      categories: normalizeCategories(input.categories),
      ingredients_text: input.ingredients_text?.trim() || null,
      directions_text: input.directions_text?.trim() || null,
      prep_time: input.prep_time?.trim() || null,
      cook_time: input.cook_time?.trim() || null,
      source_url: input.source_url?.trim() || null,
      photo_url: input.photo_url?.trim() || null,
      is_spotlight: true,
      reward_points: Math.max(0, Math.floor(input.reward_points ?? 25)),
      synced_at: input.synced_at ?? null,
      updated_at: now,
    })
    .select(RECIPE_SELECT)
    .single();

  if (result.error) logSupabaseError("addManualKitchenRecipe", result.error);
  return { data: result.data as KitchenRecipe | null, error: result.error };
}

export async function updateKitchenRecipeRewardPoints(
  supabase: SupabaseClient,
  recipeId: string,
  rewardPoints: number,
): Promise<{ data: KitchenRecipe | null; error: PostgrestError | AuthError | null }> {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const result = await supabase
    .from("kitchen_recipes")
    .update({
      reward_points: Math.max(0, Math.floor(rewardPoints)),
      updated_at: new Date().toISOString(),
    })
    .eq("id", recipeId)
    .eq("user_id", user.id)
    .select(RECIPE_SELECT)
    .single();

  if (result.error) logSupabaseError("updateKitchenRecipeRewardPoints", result.error);
  return { data: result.data as KitchenRecipe | null, error: result.error };
}

export async function toggleKitchenRecipeCooked(
  supabase: SupabaseClient,
  recipeId: string,
  cooked: boolean,
): Promise<{ data: KitchenRecipe | null; awarded: number; error: PostgrestError | AuthError | null }> {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, awarded: 0, error: authError };

  const existing = await supabase
    .from("kitchen_recipes")
    .select(RECIPE_SELECT)
    .eq("id", recipeId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (existing.error || !existing.data) {
    return {
      data: null,
      awarded: 0,
      error: existing.error ?? ({ message: "Recipe not found.", code: "not_found" } as PostgrestError),
    };
  }

  const recipe = existing.data as KitchenRecipe;
  const now = new Date().toISOString();

  if (cooked && !recipe.is_cooked) {
    const logRes = await insertTidyPointLog(supabase, {
      user_id: user.id,
      points: recipe.reward_points,
      kind: "kitchen_recipe",
      kitchen_recipe_id: recipe.id,
      task_title: recipe.title,
      reason: `Cooked recipe: ${recipe.title}`,
      persist_reason: true,
      created_at: now,
    });
    if (logRes.error) return { data: null, awarded: 0, error: logRes.error };
  } else if (!cooked && recipe.is_cooked) {
    const reverseError = await reverseKitchenRecipePayout(supabase, user.id, recipe.id);
    if (reverseError) return { data: null, awarded: 0, error: reverseError };
  } else {
    return { data: recipe, awarded: 0, error: null };
  }

  const update = await supabase
    .from("kitchen_recipes")
    .update({
      is_cooked: cooked,
      cooked_at: cooked ? now : null,
      updated_at: now,
    })
    .eq("id", recipe.id)
    .eq("user_id", user.id)
    .select(RECIPE_SELECT)
    .single();

  if (update.error) {
    logSupabaseError("toggleKitchenRecipeCooked", update.error);
    return { data: null, awarded: 0, error: update.error };
  }

  return {
    data: update.data as KitchenRecipe,
    awarded: cooked ? recipe.reward_points : -recipe.reward_points,
    error: null,
  };
}

export async function updateKitchenRecipeCategories(
  supabase: SupabaseClient,
  recipeId: string,
  categories: string[],
): Promise<{ data: KitchenRecipe | null; error: PostgrestError | AuthError | null }> {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const result = await supabase
    .from("kitchen_recipes")
    .update({
      categories: normalizeCategories(categories),
      updated_at: new Date().toISOString(),
    })
    .eq("id", recipeId)
    .eq("user_id", user.id)
    .select(RECIPE_SELECT)
    .single();

  if (result.error) logSupabaseError("updateKitchenRecipeCategories", result.error);
  return { data: result.data as KitchenRecipe | null, error: result.error };
}

function mergeCategoryAction(
  categories: string[],
  action: "add" | "remove",
  categoryName: string,
): string[] {
  const trimmed = categoryName.trim();
  if (!trimmed) return normalizeCategories(categories);

  const normalized = normalizeCategories(categories);
  const lower = trimmed.toLowerCase();

  if (action === "add") {
    if (normalized.some((c) => c.toLowerCase() === lower)) return normalized;
    return [...normalized, trimmed];
  }

  return normalized.filter((c) => c.toLowerCase() !== lower);
}

export async function bulkUpdateRecipeCategories(
  supabase: SupabaseClient,
  recipeIds: string[],
  action: "add" | "remove",
  categoryName: string,
): Promise<{ data: KitchenRecipe[]; error: PostgrestError | AuthError | null }> {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: [], error: authError };

  const uniqueIds = [...new Set(recipeIds)];
  if (uniqueIds.length === 0) return { data: [], error: null };

  const category = categoryName.trim();
  if (!category) {
    return {
      data: [],
      error: { message: "Category name is required.", code: "validation_error" } as PostgrestError,
    };
  }

  const { data: rows, error: fetchError } = await supabase
    .from("kitchen_recipes")
    .select("id, categories")
    .eq("user_id", user.id)
    .in("id", uniqueIds);

  if (fetchError) {
    logSupabaseError("bulkUpdateRecipeCategories select", fetchError);
    return { data: [], error: fetchError };
  }

  const now = new Date().toISOString();
  const updated: KitchenRecipe[] = [];

  for (const row of rows ?? []) {
    const nextCategories = mergeCategoryAction(
      (row.categories as string[]) ?? [],
      action,
      category,
    );

    const result = await supabase
      .from("kitchen_recipes")
      .update({ categories: nextCategories, updated_at: now })
      .eq("id", row.id)
      .eq("user_id", user.id)
      .select(RECIPE_SELECT)
      .single();

    if (result.error) {
      logSupabaseError("bulkUpdateRecipeCategories update", result.error);
      return { data: [], error: result.error };
    }

    if (result.data) updated.push(result.data as KitchenRecipe);
  }

  return { data: updated, error: null };
}

export async function deleteKitchenRecipe(
  supabase: SupabaseClient,
  recipeId: string,
): Promise<{ error: PostgrestError | AuthError | null }> {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };

  await reverseKitchenRecipePayout(supabase, user.id, recipeId);

  const result = await supabase
    .from("kitchen_recipes")
    .delete()
    .eq("id", recipeId)
    .eq("user_id", user.id);
  if (result.error) logSupabaseError("deleteKitchenRecipe", result.error);
  return { error: result.error };
}