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

export async function saveLibraryBook(supabase: SupabaseClient, input: SaveLibraryBookInput): Promise<{ data: SaveLibraryBookResult | null; error: PostgrestError | null }> { if (!validInput(input)) return { data: null, error: { message: "Check the book title, finished date, rating, and reward points.", code: "validation_error" } as PostgrestError }; const { user, error: userError } = await requireAuthUser(supabase); if (userError || !user) return { data: null, error: authError(userError) }; const isRead = input.status === "read"; const finishedYear = isRead ? (input.finished_year ?? new Date().getFullYear()) : null; const finishedDate = isRead ? input.finished_date : null; let existing: { points_awarded?: boolean } | null = null; if (input.id) { const prev = await supabase.from("library_books").select("points_awarded").eq("id", input.id).eq("user_id", user.id).single(); if (prev.error) return report("saveLibraryBook", prev.error); existing = prev.data; } const payload = { user_id: user.id, title: input.title.trim(), author: input.author.trim() || null, status: input.status, cover_url: input.cover_url, reward_points: input.reward_points, finished_year: finishedYear, finished_date: finishedDate, rating: input.rating, notes: input.notes.trim() || null, updated_at: new Date().toISOString() }; const res = input.id ? await supabase.from("library_books").update(payload).eq("id", input.id).eq("user_id", user.id).select(LIBRARY_BOOK_SELECT).single() : await supabase.from("library_books").insert(payload).select(LIBRARY_BOOK_SELECT).single(); if (res.error) return report("saveLibraryBook", res.error); let book = normalizeLibraryBook(res.data as Record<string, unknown>); let pointsChanged = false; const alreadyAwarded = Boolean(existing?.points_awarded ?? book.points_awarded); if (isRead && !alreadyAwarded && book.reward_points > 0) { await supabase.from("tidy_point_logs").insert({ user_id: user.id, points: book.reward_points, delta: book.reward_points, kind: "library_book", library_book_id: book.id, reason: "Finished Book: " + book.title }); const upd = await supabase.from("library_books").update({ points_awarded: true }).eq("id", book.id).eq("user_id", user.id).select(LIBRARY_BOOK_SELECT).single(); if (!upd.error && upd.data) book = normalizeLibraryBook(upd.data as Record<string, unknown>); pointsChanged = true; } else if (!isRead && alreadyAwarded) { await supabase.from("tidy_point_logs").delete().eq("user_id", user.id).eq("library_book_id", book.id); const upd = await supabase.from("library_books").update({ points_awarded: false }).eq("id", book.id).eq("user_id", user.id).select(LIBRARY_BOOK_SELECT).single(); if (!upd.error && upd.data) book = normalizeLibraryBook(upd.data as Record<string, unknown>); pointsChanged = true; } return { data: { book, pointsChanged }, error: null }; }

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
