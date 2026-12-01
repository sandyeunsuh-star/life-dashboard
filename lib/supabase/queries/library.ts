import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "@/lib/supabase/errors";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import {
  LIBRARY_BOOK_STATUSES,
  type LibraryBook,
  type LibraryBookStatus,
  type LibrarySnapshot,
  type SaveLibraryBookInput,
  type SaveLibraryBookResult,
} from "@/lib/supabase/types/library";

const LIBRARY_BOOK_SELECT =
  "id, user_id, title, author, status, cover_url, reward_points, points_awarded, finished_year, finished_date, rating, notes, created_at, updated_at";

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

function isLibraryBookStatus(value: unknown): value is LibraryBookStatus {
  return (
    typeof value === "string" &&
    LIBRARY_BOOK_STATUSES.some((status) => status === value)
  );
}

function validFinishedDate(value: string | null) {
  if (value === null) return true;
  if (!/^\d{4}-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/.test(value)) {
    return false;
  }
  const [yearText, monthText, dayText] = value.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  if (year < 1) return false;
  if (value.length === 7) return true;
  const leapYear =
    year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthLengths = [
    31,
    leapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  return Number(dayText) <= monthLengths[month - 1];
}

function normalizeLibraryBook(row: Record<string, unknown>): LibraryBook {
  if (!isLibraryBookStatus(row.status)) {
    throw new Error(`Unexpected library book status: ${String(row.status)}`);
  }

  return {
    id: row.id as string,
    user_id: row.user_id as string,
    title: String(row.title ?? ""),
    author: nullableText(row.author),
    status: row.status,
    cover_url: nullableText(row.cover_url),
    reward_points: Number(row.reward_points ?? 0),
    points_awarded: Boolean(row.points_awarded),
    finished_year:
      row.finished_year == null ? null : Number(row.finished_year),
    finished_date: nullableText(row.finished_date),
    rating: row.rating == null ? null : Number(row.rating),
    notes: nullableText(row.notes),
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

function validInput(input: SaveLibraryBookInput) {
  const validCover = (() => {
    if (!input.cover_url) return true;
    try {
      return ["http:", "https:"].includes(new URL(input.cover_url).protocol);
    } catch {
      return false;
    }
  })();
  return (
    input.title.trim().length > 0 &&
    LIBRARY_BOOK_STATUSES.includes(input.status) &&
    Number.isInteger(input.reward_points) &&
    input.reward_points >= 0 &&
    (input.finished_year === null ||
      (Number.isInteger(input.finished_year) && input.finished_year >= 1)) &&
    validFinishedDate(input.finished_date) &&
    (input.rating === null ||
      (Number.isInteger(input.rating) &&
        input.rating >= 1 &&
        input.rating <= 5)) &&
    validCover
  );
}

export async function fetchLibrarySnapshot(
  supabase: SupabaseClient,
): Promise<{ data: LibrarySnapshot | null; error: PostgrestError | null }> {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const { data, error } = await supabase
    .from("library_books")
    .select(LIBRARY_BOOK_SELECT)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) return report("fetchLibrarySnapshot", error);
  return {
    data: {
      books: (data ?? []).map((row) =>
        normalizeLibraryBook(row as Record<string, unknown>),
      ),
    },
    error: null,
  };
}

export async function saveLibraryBook(
  supabase: SupabaseClient,
  input: SaveLibraryBookInput,
): Promise<{ data: SaveLibraryBookResult | null; error: PostgrestError | null }> {
  if (!validInput(input)) {
    return {
      data: null,
      error: {
        message: "Check the book title, finished date, rating, and reward points.",
        code: "validation_error",
      } as PostgrestError,
    };
  }

  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const { data, error } = await supabase.rpc("save_library_book", {
    p_id: input.id ?? null,
    p_title: input.title.trim(),
    p_author: input.author.trim() || null,
    p_status: input.status,
    p_cover_url: input.cover_url,
    p_reward_points: input.reward_points,
    p_finished_year: input.finished_year,
    p_finished_date: input.finished_date,
    p_rating: input.rating,
    p_notes: input.notes.trim() || null,
  });

  if (error) return report("saveLibraryBook", error);
  if (!data || typeof data !== "object" || !("book" in data)) {
    return {
      data: null,
      error: {
        message: "The saved book response was incomplete.",
        code: "invalid_response",
      } as PostgrestError,
    };
  }

  const result = data as {
    book: Record<string, unknown>;
    points_changed?: boolean;
  };
  return {
    data: {
      book: normalizeLibraryBook(result.book),
      pointsChanged: Boolean(result.points_changed),
    },
    error: null,
  };
}

export async function deleteLibraryBook(
  supabase: SupabaseClient,
  id: string,
): Promise<{ data: { pointsChanged: boolean } | null; error: PostgrestError | null }> {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) {
    return { data: null, error: authError(userError) };
  }

  const { data, error } = await supabase
    .from("library_books")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id, points_awarded")
    .single();

  if (error) return report("deleteLibraryBook", error);
  return {
    data: { pointsChanged: Boolean(data.points_awarded) },
    error: null,
  };
}
