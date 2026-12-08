import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "@/lib/supabase/errors";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import {
  WATCH_LIST_STATUSES,
  type CurrentlyWatchingWatchListItem,
  type SaveWatchListItemInput,
  type WatchListItem,
  type WatchListMediaType,
  type WatchListSnapshot,
  type WatchListStatus,
} from "@/lib/supabase/types/watch-list";

const WATCH_LIST_SELECT =
  "id, user_id, title, media_type, status, platform, season_episode, rating, poster_url, poster_path, recommended_by, notes, started_at, finished_at, created_at, updated_at";

function authError(error: Error | null): PostgrestError | null {
  return error
    ? ({ message: error.message, code: error.name } as PostgrestError)
    : null;
}

function report<T>(action: string, error: PostgrestError) {
  logSupabaseError(action, error);
  return { data: null as T | null, error };
}

function nullableText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function isMediaType(value: unknown): value is WatchListMediaType {
  return value === "tv" || value === "movie";
}

function isStatus(value: unknown): value is WatchListStatus {
  return (
    typeof value === "string" &&
    WATCH_LIST_STATUSES.some((status) => status === value)
  );
}

function normalizeItem(row: Record<string, unknown>): WatchListItem {
  if (!isMediaType(row.media_type) || !isStatus(row.status)) {
    throw new Error("The Watch List contains an unsupported media type or status.");
  }

  return {
    id: String(row.id),
    user_id: String(row.user_id),
    title: String(row.title ?? ""),
    media_type: row.media_type,
    status: row.status,
    platform: nullableText(row.platform),
    season_episode: nullableText(row.season_episode),
    rating: row.rating == null ? null : Number(row.rating),
    poster_url: nullableText(row.poster_url),
    poster_path: nullableText(row.poster_path),
    recommended_by: nullableText(row.recommended_by),
    notes: nullableText(row.notes),
    started_at: nullableText(row.started_at),
    finished_at: nullableText(row.finished_at),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function validPosterUrl(value: string | null) {
  if (!value) return true;
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function validInput(input: SaveWatchListItemInput) {
  return (
    input.title.trim().length > 0 &&
    isMediaType(input.media_type) &&
    isStatus(input.status) &&
    (input.rating === null ||
      (Number.isInteger(input.rating) &&
        input.rating >= 1 &&
        input.rating <= 5)) &&
    validPosterUrl(input.poster_url)
  );
}

export async function fetchWatchListSnapshot(
  supabase: SupabaseClient,
): Promise<{ data: WatchListSnapshot | null; error: PostgrestError | null }> {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const { data, error } = await supabase
    .from("watch_list_items")
    .select(WATCH_LIST_SELECT)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) return report("fetchWatchListSnapshot", error);
  return {
    data: {
      items: (data ?? []).map((row) =>
        normalizeItem(row as Record<string, unknown>),
      ),
    },
    error: null,
  };
}

export async function fetchCurrentlyWatching(
  supabase: SupabaseClient,
): Promise<{
  data: CurrentlyWatchingWatchListItem[] | null;
  error: PostgrestError | null;
}> {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const { data, error } = await supabase
    .from("watch_list_items")
    .select("id, title, media_type, platform, season_episode, poster_url")
    .eq("user_id", user.id)
    .eq("status", "watching")
    .order("updated_at", { ascending: false });

  if (error) return report("fetchCurrentlyWatching", error);
  return {
    data: (data ?? []).map((row) => {
      if (!isMediaType(row.media_type)) {
        throw new Error(
          `Unexpected Watch List media type: ${String(row.media_type)}`,
        );
      }
      return {
        id: String(row.id),
        title: String(row.title ?? ""),
        media_type: row.media_type,
        platform: nullableText(row.platform),
        season_episode: nullableText(row.season_episode),
        poster_url: nullableText(row.poster_url),
      };
    }),
    error: null,
  };
}

export async function saveWatchListItem(
  supabase: SupabaseClient,
  input: SaveWatchListItemInput,
): Promise<{ data: WatchListItem | null; error: PostgrestError | null }> {
  if (!validInput(input)) {
    return {
      data: null,
      error: {
        message: "Check the title, media type, status, rating, and poster URL.",
        code: "validation_error",
      } as PostgrestError,
    };
  }

  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const now = new Date().toISOString();
  let previous: Pick<WatchListItem, "started_at" | "finished_at"> | null =
    null;
  if (input.id) {
    const result = await supabase
      .from("watch_list_items")
      .select("started_at, finished_at")
      .eq("id", input.id)
      .eq("user_id", user.id)
      .single();
    if (result.error) return report("saveWatchListItem", result.error);
    previous = result.data;
  }

  const payload = {
    user_id: user.id,
    title: input.title.trim(),
    media_type: input.media_type,
    status: input.status,
    platform: nullableText(input.platform),
    season_episode: nullableText(input.season_episode),
    rating: input.rating,
    poster_url: input.poster_url,
    poster_path: input.poster_path,
    recommended_by: nullableText(input.recommended_by),
    notes: nullableText(input.notes),
    started_at:
      input.status === "watching"
        ? (previous?.started_at ?? now)
        : (previous?.started_at ?? null),
    finished_at:
      input.status === "watched" ? (previous?.finished_at ?? now) : null,
    updated_at: now,
  };

  const result = input.id
    ? await supabase
        .from("watch_list_items")
        .update(payload)
        .eq("id", input.id)
        .eq("user_id", user.id)
        .select(WATCH_LIST_SELECT)
        .single()
    : await supabase
        .from("watch_list_items")
        .insert(payload)
        .select(WATCH_LIST_SELECT)
        .single();

  if (result.error) return report("saveWatchListItem", result.error);
  return {
    data: normalizeItem(result.data as Record<string, unknown>),
    error: null,
  };
}

export async function updateWatchListItem(
  supabase: SupabaseClient,
  id: string,
  patch: {
    status?: WatchListStatus;
    season_episode?: string | null;
  },
): Promise<{ data: WatchListItem | null; error: PostgrestError | null }> {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const updates: Record<string, string | null> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.season_episode !== undefined) {
    updates.season_episode = nullableText(patch.season_episode);
  }

  if (patch.status !== undefined) {
    if (!isStatus(patch.status)) {
      return {
        data: null,
        error: {
          message: "Choose a valid Watch List status.",
          code: "validation_error",
        } as PostgrestError,
      };
    }
    const previous = await supabase
      .from("watch_list_items")
      .select("started_at, finished_at")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();
    if (previous.error) return report("updateWatchListItem", previous.error);
    const now = new Date().toISOString();
    updates.status = patch.status;
    updates.started_at =
      patch.status === "watching"
        ? (previous.data.started_at ?? now)
        : previous.data.started_at;
    updates.finished_at =
      patch.status === "watched"
        ? (previous.data.finished_at ?? now)
        : null;
  }

  const { data, error } = await supabase
    .from("watch_list_items")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id)
    .select(WATCH_LIST_SELECT)
    .single();

  if (error) return report("updateWatchListItem", error);
  return {
    data: normalizeItem(data as Record<string, unknown>),
    error: null,
  };
}

export async function deleteWatchListItem(
  supabase: SupabaseClient,
  id: string,
): Promise<{ data: { poster_path: string | null } | null; error: PostgrestError | null }> {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const { data, error } = await supabase
    .from("watch_list_items")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("poster_path")
    .single();

  if (error) return report("deleteWatchListItem", error);
  return {
    data: { poster_path: nullableText(data.poster_path) },
    error: null,
  };
}
