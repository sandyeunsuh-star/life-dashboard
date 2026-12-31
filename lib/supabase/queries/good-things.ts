import type { SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "../errors";
import { requireAuthUser } from "../require-auth-user";
import type { LifeGoodThingRow } from "../types/good-things";

const SELECT =
  "id, user_id, title, story, category, happened_on, is_favorite, created_at, updated_at";

function trimOrNull(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t || null;
}

function normalize(row: Record<string, unknown>): LifeGoodThingRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    title: String(row.title ?? "").trim(),
    story: typeof row.story === "string" ? row.story : "",
    category: trimOrNull(row.category as string | null),
    happened_on: row.happened_on as string,
    is_favorite: Boolean(row.is_favorite),
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

export async function fetchGoodThingsSnapshot(supabase: SupabaseClient) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("life_good_things")
    .select(SELECT)
    .eq("user_id", user.id)
    .order("happened_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    logSupabaseError("fetchGoodThingsSnapshot", error);
    return { data: null, error };
  }

  return {
    data: (data ?? []).map((row) => normalize(row as Record<string, unknown>)),
    error: null,
  };
}

export async function createLifeGoodThing(
  supabase: SupabaseClient,
  input: {
    title: string;
    story?: string;
    category?: string | null;
    happened_on: string;
  },
) {
  const title = input.title.trim();
  if (!title) return { data: null, error: { message: "What good thing happened?" } };
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("life_good_things")
    .insert({
      user_id: user.id,
      title,
      story: input.story?.trim() ?? "",
      category: trimOrNull(input.category),
      happened_on: input.happened_on,
    })
    .select(SELECT)
    .single();

  if (error) {
    logSupabaseError("createLifeGoodThing", error);
    return { data: null, error };
  }
  return { data: normalize(data as Record<string, unknown>), error: null };
}

export async function updateLifeGoodThing(
  supabase: SupabaseClient,
  id: string,
  patch: {
    title?: string;
    story?: string;
    category?: string | null;
    happened_on?: string;
    is_favorite?: boolean;
  },
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.title !== undefined) {
    const title = patch.title.trim();
    if (!title) return { data: null, error: { message: "Title cannot be empty." } };
    payload.title = title;
  }
  if (patch.story !== undefined) payload.story = patch.story;
  if (patch.category !== undefined) payload.category = trimOrNull(patch.category);
  if (patch.happened_on !== undefined) payload.happened_on = patch.happened_on;
  if (patch.is_favorite !== undefined) payload.is_favorite = patch.is_favorite;

  const { data, error } = await supabase
    .from("life_good_things")
    .update(payload)
    .eq("id", id)
    .eq("user_id", user.id)
    .select(SELECT)
    .single();

  if (error) {
    logSupabaseError("updateLifeGoodThing", error);
    return { data: null, error };
  }
  return { data: normalize(data as Record<string, unknown>), error: null };
}

export async function deleteLifeGoodThing(supabase: SupabaseClient, id: string) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };

  const { error } = await supabase
    .from("life_good_things")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) logSupabaseError("deleteLifeGoodThing", error);
  return { error };
}