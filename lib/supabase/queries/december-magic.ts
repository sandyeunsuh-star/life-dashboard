import type { SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "../errors";
import { requireAuthUser } from "../require-auth-user";
import type {
  DecemberMagicEntryRow,
  CreateDecemberMagicMovieInput,
  DecemberMagicMovieRow,
  DecemberMagicPhoto,
  DecemberMagicReflectionRow,
  DecemberMagicRepeatTradition,
  DecemberMagicTraditionRow,
  UpdateDecemberMagicMovieInput,
  UpsertDecemberMagicEntryInput,
  UpsertDecemberMagicReflectionInput,
} from "../types/december-magic";

const TRADITION_SELECT =
  "id, user_id, year, idea, details, is_done, created_at, updated_at";
const REFLECTION_SELECT =
  "id, user_id, year, repeat_traditions, favorite_bake_drink, favorite_scent, favorite_watch, coziest_moment, closing_note, created_at, updated_at";
const ENTRY_SELECT =
  "id, user_id, year, day_number, entry_date, story_headline, story_text, photos, created_at, updated_at";
const MOVIE_SELECT =
  "id, user_id, year, title, note, poster_url, is_watched, created_at, updated_at";

function normalizeRepeatTraditions(raw: unknown): DecemberMagicRepeatTradition[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
    .map((row) => ({
      id: typeof row.id === "string" ? row.id : crypto.randomUUID(),
      label: typeof row.label === "string" ? row.label : "",
      tag:
        row.tag === "keep"
          ? ("keep" as const)
          : row.tag === "new"
            ? ("new" as const)
            : null,
    }))
    .filter((row) => row.label.trim());
}

function normalizeReflection(
  row: Record<string, unknown>,
): DecemberMagicReflectionRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    year: Number(row.year),
    repeat_traditions: normalizeRepeatTraditions(row.repeat_traditions),
    favorite_bake_drink:
      typeof row.favorite_bake_drink === "string" ? row.favorite_bake_drink : null,
    favorite_scent: typeof row.favorite_scent === "string" ? row.favorite_scent : null,
    favorite_watch: typeof row.favorite_watch === "string" ? row.favorite_watch : null,
    coziest_moment:
      typeof row.coziest_moment === "string" ? row.coziest_moment : null,
    closing_note: typeof row.closing_note === "string" ? row.closing_note : null,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

function normalizeTradition(
  row: Record<string, unknown>,
): DecemberMagicTraditionRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    year: Number(row.year ?? 2026),
    idea: row.idea as string,
    details: typeof row.details === "string" ? row.details : null,
    is_done: Boolean(row.is_done),
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

function normalizeMovie(row: Record<string, unknown>): DecemberMagicMovieRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    year: Number(row.year),
    title: row.title as string,
    note: typeof row.note === "string" ? row.note : null,
    poster_url: typeof row.poster_url === "string" ? row.poster_url : null,
    is_watched: Boolean(row.is_watched),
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
    entry_date: row.entry_date as string,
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

  const [traditionsResult, entriesResult, reflectionResult] = await Promise.all([
    supabase
      .from("december_magic_traditions")
      .select(TRADITION_SELECT)
      .eq("user_id", user.id)
      .eq("year", year)
      .order("created_at", { ascending: true }),
    supabase
      .from("december_magic_entries")
      .select(ENTRY_SELECT)
      .eq("user_id", user.id)
      .eq("year", year)
      .order("day_number", { ascending: true }),
    supabase
      .from("december_magic_reflections")
      .select(REFLECTION_SELECT)
      .eq("user_id", user.id)
      .eq("year", year)
      .maybeSingle(),
  ]);

  if (traditionsResult.error) {
    logSupabaseError("fetchDecemberMagicSnapshot traditions", traditionsResult.error);
    return { data: null, error: traditionsResult.error };
  }
  if (entriesResult.error) {
    logSupabaseError("fetchDecemberMagicSnapshot entries", entriesResult.error);
    return { data: null, error: entriesResult.error };
  }
  if (reflectionResult.error) {
    logSupabaseError("fetchDecemberMagicSnapshot reflection", reflectionResult.error);
    return { data: null, error: reflectionResult.error };
  }

  return {
    data: {
      traditions: (traditionsResult.data ?? []).map((row) =>
        normalizeTradition(row as Record<string, unknown>),
      ),
      entries: (entriesResult.data ?? []).map((row) =>
        normalizeEntry(row as Record<string, unknown>),
      ),
      reflection: reflectionResult.data
        ? normalizeReflection(reflectionResult.data as Record<string, unknown>)
        : null,
    },
    error: null,
  };
}

export async function listDecemberMagicYears(supabase: SupabaseClient) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const [traditionsResult, reflectionsResult] = await Promise.all([
    supabase
      .from("december_magic_traditions")
      .select("year")
      .eq("user_id", user.id),
    supabase
      .from("december_magic_reflections")
      .select("year")
      .eq("user_id", user.id),
  ]);

  if (traditionsResult.error) {
    logSupabaseError("listDecemberMagicYears traditions", traditionsResult.error);
    return { data: null, error: traditionsResult.error };
  }
  if (reflectionsResult.error) {
    logSupabaseError("listDecemberMagicYears reflections", reflectionsResult.error);
    return { data: null, error: reflectionsResult.error };
  }

  const years = [
    ...(traditionsResult.data ?? []).map((row) => Number(row.year)),
    ...(reflectionsResult.data ?? []).map((row) => Number(row.year)),
  ];

  return {
    data: [...new Set(years.filter(Number.isInteger))].sort((a, b) => a - b),
    error: null,
  };
}

export async function upsertDecemberMagicReflection(
  supabase: SupabaseClient,
  input: UpsertDecemberMagicReflectionInput,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const trimOrNull = (value: string | null) => {
    const t = value?.trim();
    return t || null;
  };

  const { data, error } = await supabase
    .from("december_magic_reflections")
    .upsert(
      {
        user_id: user.id,
        year: input.year,
        repeat_traditions: input.repeat_traditions,
        favorite_bake_drink: trimOrNull(input.favorite_bake_drink),
        favorite_scent: trimOrNull(input.favorite_scent),
        favorite_watch: trimOrNull(input.favorite_watch),
        coziest_moment: trimOrNull(input.coziest_moment),
        closing_note: trimOrNull(input.closing_note),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,year" },
    )
    .select(REFLECTION_SELECT)
    .single();

  if (error) {
    logSupabaseError("upsertDecemberMagicReflection", error);
    return { data: null, error };
  }
  return {
    data: normalizeReflection(data as Record<string, unknown>),
    error: null,
  };
}

export async function listDecemberMagicMovies(
  supabase: SupabaseClient,
  year: number,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("december_magic_movies")
    .select(MOVIE_SELECT)
    .eq("user_id", user.id)
    .eq("year", year)
    .order("created_at", { ascending: false });

  if (error) {
    logSupabaseError("listDecemberMagicMovies", error);
    return { data: null, error };
  }
  return {
    data: (data ?? []).map((row) =>
      normalizeMovie(row as Record<string, unknown>),
    ),
    error: null,
  };
}

export async function createDecemberMagicMovie(
  supabase: SupabaseClient,
  input: CreateDecemberMagicMovieInput,
) {
  const title = input.title.trim();
  if (!title) {
    return { data: null, error: { message: "Add a movie title first." } };
  }
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("december_magic_movies")
    .insert({
      user_id: user.id,
      year: input.year,
      title,
      note: input.note?.trim() || null,
      poster_url: input.poster_url?.trim() || null,
    })
    .select(MOVIE_SELECT)
    .single();

  if (error) {
    logSupabaseError("createDecemberMagicMovie", error);
    return { data: null, error };
  }
  return { data: normalizeMovie(data as Record<string, unknown>), error: null };
}

export async function toggleDecemberMagicMovieWatched(
  supabase: SupabaseClient,
  id: string,
  year: number,
  isWatched: boolean,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("december_magic_movies")
    .update({ is_watched: isWatched, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("year", year)
    .select(MOVIE_SELECT)
    .single();

  if (error) {
    logSupabaseError("toggleDecemberMagicMovieWatched", error);
    return { data: null, error };
  }
  return { data: normalizeMovie(data as Record<string, unknown>), error: null };
}

export async function updateDecemberMagicMovie(
  supabase: SupabaseClient,
  input: UpdateDecemberMagicMovieInput,
) {
  const title = input.title.trim();
  if (!title) {
    return { data: null, error: { message: "Movie title cannot be empty." } };
  }
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("december_magic_movies")
    .update({
      title,
      note: input.note?.trim() || null,
      poster_url: input.poster_url?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.id)
    .eq("user_id", user.id)
    .eq("year", input.year)
    .select(MOVIE_SELECT)
    .single();

  if (error) {
    logSupabaseError("updateDecemberMagicMovie", error);
    return { data: null, error };
  }
  return { data: normalizeMovie(data as Record<string, unknown>), error: null };
}

export async function deleteDecemberMagicMovie(
  supabase: SupabaseClient,
  id: string,
  year: number,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };

  const { error } = await supabase
    .from("december_magic_movies")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("year", year);
  if (error) logSupabaseError("deleteDecemberMagicMovie", error);
  return { error };
}

export async function addDecemberMagicTradition(
  supabase: SupabaseClient,
  year: number,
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
      year,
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

export async function updateDecemberMagicTradition(
  supabase: SupabaseClient,
  id: string,
  title: string,
  details: string,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const trimmedTitle = title.trim();
  if (!trimmedTitle) {
    return { data: null, error: { message: "Add a title for this tradition." } };
  }

  const { data, error } = await supabase
    .from("december_magic_traditions")
    .update({
      idea: trimmedTitle,
      details: details.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(TRADITION_SELECT)
    .single();

  if (error) {
    logSupabaseError("updateDecemberMagicTradition", error);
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
        entry_date: `${input.year}-12-${String(input.day_number).padStart(2, "0")}`,
        story_headline: input.story_headline.trim() || null,
        story_text: input.story_text.trim() || null,
        photos: input.photos.slice(0, 4),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,entry_date" },
    )
    .select(ENTRY_SELECT)
    .single();

  if (error) {
    logSupabaseError("upsertDecemberMagicEntry", error);
    return { data: null, error };
  }
  return { data: normalizeEntry(data as Record<string, unknown>), error: null };
}
