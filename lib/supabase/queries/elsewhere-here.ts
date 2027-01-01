import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { WORLD_TOUR_ITINERARY } from "@/lib/elsewhere-here/itinerary";

import { logSupabaseError } from "../errors";
import { requireAuthUser } from "../require-auth-user";
import type {
  WorldTourChecklistItem,
  WorldTourMemoryInput,
  WorldTourMemoryRow,
  WorldTourMonthRow,
  WorldTourMonthUpdate,
} from "../types/elsewhere-here";

const MONTH_SELECT =
  "id, user_id, year, month, city, country, season, climate_note, why_it_fits, at_home_ritual, outside_outing, beauty_hair, wardrobe_bag, cultural_habit, signature_dish, dish_notes, checklist, is_completed, reflection_note, dish_verdict, outing_location, created_at, updated_at";
const MEMORY_SELECT =
  "id, user_id, month_id, title, entry_date, story, photo_url, tag, created_at, updated_at";

function normalizeChecklist(raw: unknown): WorldTourChecklistItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === "object",
    )
    .filter(
      (item) =>
        typeof item.id === "string" &&
        typeof item.label === "string" &&
        typeof item.done === "boolean",
    )
    .map((item) => ({
      id: item.id as string,
      label: item.label as string,
      done: item.done as boolean,
    }));
}

function normalizeMonth(row: Record<string, unknown>): WorldTourMonthRow {
  return {
    ...(row as unknown as WorldTourMonthRow),
    year: Number(row.year),
    month: Number(row.month),
    checklist: normalizeChecklist(row.checklist),
    is_completed: Boolean(row.is_completed),
  };
}

function normalizeMemory(row: Record<string, unknown>): WorldTourMemoryRow {
  return {
    ...(row as unknown as WorldTourMemoryRow),
    photo_url: typeof row.photo_url === "string" ? row.photo_url : null,
  };
}

export async function fetchWorldTourSnapshot(supabase: SupabaseClient) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const [monthsResult, memoriesResult] = await Promise.all([
    supabase
      .from("world_tour_months")
      .select(MONTH_SELECT)
      .eq("user_id", user.id)
      .eq("year", 2027)
      .order("month", { ascending: true }),
    supabase
      .from("world_tour_memories")
      .select(MEMORY_SELECT)
      .eq("user_id", user.id)
      .order("entry_date", { ascending: false }),
  ]);

  if (monthsResult.error) {
    logSupabaseError("fetchWorldTourSnapshot months", monthsResult.error);
    return { data: null, error: monthsResult.error };
  }
  if (memoriesResult.error) {
    logSupabaseError("fetchWorldTourSnapshot memories", memoriesResult.error);
    return { data: null, error: memoriesResult.error };
  }

  return {
    data: {
      months: (monthsResult.data ?? []).map((row) =>
        normalizeMonth(row as Record<string, unknown>),
      ),
      memories: (memoriesResult.data ?? []).map((row) =>
        normalizeMemory(row as Record<string, unknown>),
      ),
    },
    error: null,
  };
}

export async function seedWorldTourItinerary(supabase: SupabaseClient) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };

  const { error } = await supabase.from("world_tour_months").upsert(
    WORLD_TOUR_ITINERARY.map((item) => ({
      ...item,
      user_id: user.id,
      year: 2027,
    })),
    {
      onConflict: "user_id,year,month",
      ignoreDuplicates: true,
    },
  );
  if (error) logSupabaseError("seedWorldTourItinerary", error);
  return { error };
}

export async function updateWorldTourMonth(
  supabase: SupabaseClient,
  id: string,
  patch: WorldTourMonthUpdate,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("world_tour_months")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(MONTH_SELECT)
    .single();

  if (error) {
    logSupabaseError("updateWorldTourMonth", error);
    return { data: null, error };
  }
  return {
    data: normalizeMonth(data as Record<string, unknown>),
    error: null,
  };
}

export async function swapWorldTourDestinations(
  supabase: SupabaseClient,
  first: WorldTourMonthRow,
  second: WorldTourMonthRow,
) {
  const fields: (keyof WorldTourMonthUpdate)[] = [
    "city",
    "country",
    "season",
    "climate_note",
    "why_it_fits",
    "at_home_ritual",
    "outside_outing",
    "beauty_hair",
    "wardrobe_bag",
    "cultural_habit",
    "signature_dish",
    "dish_notes",
    "checklist",
  ];
  const firstPatch: WorldTourMonthUpdate = {};
  const secondPatch: WorldTourMonthUpdate = {};
  for (const field of fields) {
    Object.assign(firstPatch, { [field]: second[field] });
    Object.assign(secondPatch, { [field]: first[field] });
  }

  const firstUpdate = await updateWorldTourMonth(supabase, first.id, firstPatch);
  if (firstUpdate.error || !firstUpdate.data) {
    return { error: firstUpdate.error };
  }
  const secondUpdate = await updateWorldTourMonth(
    supabase,
    second.id,
    secondPatch,
  );
  if (secondUpdate.error || !secondUpdate.data) {
    const rollback = await updateWorldTourMonth(supabase, first.id, secondPatch);
    if (rollback.error) {
      logSupabaseError("swapWorldTourDestinations rollback", rollback.error);
    }
    return { error: secondUpdate.error };
  }
  return { data: [firstUpdate.data, secondUpdate.data] as const, error: null };
}

export async function upsertWorldTourMemory(
  supabase: SupabaseClient,
  input: WorldTourMemoryInput,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };
  if (!input.title.trim()) {
    return {
      data: null,
      error: { message: "Add a title for this moment." } as PostgrestError,
    };
  }

  const payload = {
    user_id: user.id,
    month_id: input.month_id,
    title: input.title.trim(),
    entry_date: input.entry_date,
    story: input.story.trim(),
    photo_url: input.photo_url?.trim() || null,
    tag: input.tag.trim(),
    updated_at: new Date().toISOString(),
  };
  const query = input.id
    ? supabase
        .from("world_tour_memories")
        .update(payload)
        .eq("id", input.id)
        .eq("user_id", user.id)
        .select(MEMORY_SELECT)
        .single()
    : supabase
        .from("world_tour_memories")
        .insert(payload)
        .select(MEMORY_SELECT)
        .single();

  const { data, error } = await query;
  if (error) {
    logSupabaseError("upsertWorldTourMemory", error);
    return { data: null, error };
  }
  return {
    data: normalizeMemory(data as Record<string, unknown>),
    error: null,
  };
}

export async function deleteWorldTourMemory(
  supabase: SupabaseClient,
  id: string,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };
  const { error } = await supabase
    .from("world_tour_memories")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) logSupabaseError("deleteWorldTourMemory", error);
  return { error };
}
