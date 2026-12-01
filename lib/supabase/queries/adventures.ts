import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "../errors";
import { requireAuthUser } from "../require-auth-user";
import type { AdventureRow, UpsertAdventureInput } from "../types/adventures";

const SELECT = "id, user_id, status, station_name, hangul, subway_line, subway_lines, line_color, visit_date, favorite_find, field_notes, drive_url, photo_urls, photo_captions, created_at, updated_at";

function normalizeRow(row: Record<string, unknown>): AdventureRow {
  const urls = Array.isArray(row.photo_urls)
    ? row.photo_urls.filter((value): value is string => typeof value === "string").slice(0, 6)
    : [];
  const rawLines = Array.isArray(row.subway_lines)
    ? row.subway_lines.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    : [];
  const legacyLine = typeof row.subway_line === "string" ? row.subway_line : "";
  const subwayLines = rawLines.length > 0 ? rawLines : (legacyLine ? [legacyLine] : []);
  const captions = Array.isArray(row.photo_captions)
    ? row.photo_captions.filter((value): value is string => typeof value === "string")
    : [];
  while (captions.length < urls.length) captions.push("");
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    status: row.status === "upcoming" ? "upcoming" : "visited",
    station_name: row.station_name as string,
    hangul: (row.hangul as string | null) ?? null,
    subway_line: subwayLines[0] ?? legacyLine,
    subway_lines: subwayLines,
    line_color: row.line_color as string,
    visit_date: (row.visit_date as string | null) ?? null,
    favorite_find: (row.favorite_find as string | null) ?? null,
    field_notes: (row.field_notes as string | null) ?? null,
    drive_url: (row.drive_url as string | null) ?? null,
    photo_urls: urls,
    photo_captions: captions.slice(0, urls.length),
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

export async function listAdventures(supabase: SupabaseClient): Promise<{ data: AdventureRow[] | null; error: PostgrestError | null }> {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) {
    return { data: null, error: authError ? ({ message: authError.message, code: authError.name } as PostgrestError) : null };
  }
  const result = await supabase
    .from("adventures")
    .select(SELECT)
    .eq("user_id", user.id)
    .order("visit_date", { ascending: true })
    .order("created_at", { ascending: true })
    .returns<Record<string, unknown>[]>();
  if (result.error) {
    logSupabaseError("listAdventures", result.error);
    return { data: null, error: result.error };
  }
  return { data: (result.data ?? []).map(normalizeRow), error: null };
}

export async function upsertAdventure(supabase: SupabaseClient, input: UpsertAdventureInput) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const urls = input.photo_urls.slice(0, 6);
  const captions = urls.map((_, index) => input.photo_captions[index]?.trim() || "");
  const subwayLines = input.subway_lines.filter((line, index, all) => line.trim() && all.indexOf(line) === index);
  const primaryLine = subwayLines[0] ?? input.subway_line;
  const payload = {
    user_id: user.id,
    status: input.status,
    station_name: input.station_name.trim(),
    hangul: input.hangul?.trim() || null,
    subway_line: primaryLine,
    subway_lines: subwayLines,
    line_color: input.line_color,
    visit_date: input.visit_date || null,
    favorite_find: input.favorite_find?.trim() || null,
    field_notes: input.field_notes?.trim() || null,
    drive_url: input.drive_url?.trim() || null,
    photo_urls: urls,
    photo_captions: captions,
    updated_at: new Date().toISOString(),
  };

  const result = input.id
    ? await supabase.from("adventures").update(payload).eq("id", input.id).eq("user_id", user.id).select(SELECT).single()
    : await supabase.from("adventures").insert(payload).select(SELECT).single();
  if (result.error) {
    logSupabaseError("upsertAdventure", result.error);
    return { data: null, error: result.error };
  }
  return { data: normalizeRow(result.data as Record<string, unknown>), error: null };
}

export async function deleteAdventure(supabase: SupabaseClient, entryId: string) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };
  const result = await supabase.from("adventures").delete().eq("id", entryId).eq("user_id", user.id);
  if (result.error) logSupabaseError("deleteAdventure", result.error);
  return result;
}
