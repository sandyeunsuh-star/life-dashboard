import type { SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "../errors";
import { requireAuthUser } from "../require-auth-user";
import type {
  DecemberMagicEntryRow,
  DecemberMagicPhoto,
  DecemberMagicTraditionRow,
  UpsertDecemberMagicEntryInput,
} from "../types/december-magic";

const TRADITION_SELECT =
  "id, user_id, idea, details, is_done, created_at, updated_at";
const ENTRY_SELECT =
  "id, user_id, year, day_number, story_headline, story_text, photos, created_at, updated_at";

function normalizeTradition(
  row: Record<string, unknown>,
): DecemberMagicTraditionRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    idea: row.idea as string,
    details: typeof row.details === "string" ? row.details : null,
    is_done: Boolean(row.is_done),
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

function normalizePhotos(raw: unknown): DecemberMagicPhoto[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (photo): photo is Record<string, unknown> =>
        Boolean(photo) && typeof photo === "object",
    )
    .filter((photo) => typeof photo.url === "string" && photo.url.trim())
    .slice(0, 4)
    .map((photo) => ({
      url: (photo.url as string).trim(),
      caption: typeof photo.caption === "string" ? photo.caption : "",
    }));
}

function normalizeEntry(row: Record<string, unknown>): DecemberMagicEntryRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    year: Number(row.year),
    day_number: Number(row.day_number),
    story_headline:
      typeof row.story_headline === "string" ? row.story_headline : null,
    story_text: typeof row.story_text === "string" ? row.story_text : null,
    photos: normalizePhotos(row.photos),
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

export async function fetchDecemberMagicSnapshot(
  supabase: SupabaseClient,
  year: number,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const [traditionsResult, entriesResult] = await Promise.all([
    supabase
      .from("december_magic_traditions")
      .select(TRADITION_SELECT)
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("december_magic_entries")
      .select(ENTRY_SELECT)
      .eq("user_id", user.id)
      .eq("year", year)
      .order("day_number", { ascending: true }),
  ]);

  if (traditionsResult.error) {
    logSupabaseError("fetchDecemberMagicSnapshot traditions", traditionsResult.error);
    return { data: null, error: traditionsResult.error };
  }
  if (entriesResult.error) {
    logSupabaseError("fetchDecemberMagicSnapshot entries", entriesResult.error);
    return { data: null, error: entriesResult.error };
  }

  return {
    data: {
      traditions: (traditionsResult.data ?? []).map((row) =>
        normalizeTradition(row as Record<string, unknown>),
      ),
      entries: (entriesResult.data ?? []).map((row) =>
        normalizeEntry(row as Record<string, unknown>),
      ),
    },
    error: null,
  };
}

export async function addDecemberMagicTradition(
  supabase: SupabaseClient,
  idea: string,
  details?: string | null,
) {
  const trimmedIdea = idea.trim();
  if (!trimmedIdea) {
    return { data: null, error: { message: "Add a tradition or cozy idea first." } };
  }
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("december_magic_traditions")
    .insert({
      user_id: user.id,
      idea: trimmedIdea,
      details: details?.trim() || null,
    })
    .select(TRADITION_SELECT)
    .single();

  if (error) {
    logSupabaseError("addDecemberMagicTradition", error);
    return { data: null, error };
  }
  return { data: normalizeTradition(data as Record<string, unknown>), error: null };
}

export async function updateDecemberMagicTraditionDetails(
  supabase: SupabaseClient,
  id: string,
  details: string,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("december_magic_traditions")
    .update({
      details: details.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(TRADITION_SELECT)
    .single();

  if (error) {
    logSupabaseError("updateDecemberMagicTraditionDetails", error);
    return { data: null, error };
  }
  return { data: normalizeTradition(data as Record<string, unknown>), error: null };
}

export async function setDecemberMagicTraditionDone(
  supabase: SupabaseClient,
  id: string,
  isDone: boolean,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("december_magic_traditions")
    .update({ is_done: isDone, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(TRADITION_SELECT)
    .single();

  if (error) {
    logSupabaseError("setDecemberMagicTraditionDone", error);
    return { data: null, error };
  }
  return { data: normalizeTradition(data as Record<string, unknown>), error: null };
}

export async function deleteDecemberMagicTradition(
  supabase: SupabaseClient,
  id: string,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };

  const { error } = await supabase
    .from("december_magic_traditions")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) logSupabaseError("deleteDecemberMagicTradition", error);
  return { error };
}

export async function upsertDecemberMagicEntry(
  supabase: SupabaseClient,
  input: UpsertDecemberMagicEntryInput,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("december_magic_entries")
    .upsert(
      {
        user_id: user.id,
        year: input.year,
        day_number: input.day_number,
        story_headline: input.story_headline.trim() || null,
        story_text: input.story_text.trim() || null,
        photos: input.photos.slice(0, 4),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,year,day_number" },
    )
    .select(ENTRY_SELECT)
    .single();

  if (error) {
    logSupabaseError("upsertDecemberMagicEntry", error);
    return { data: null, error };
  }
  return { data: normalizeEntry(data as Record<string, unknown>), error: null };
}
