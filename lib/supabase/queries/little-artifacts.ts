import type { SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "@/lib/supabase/errors";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import type {
  LittleArtifactInput,
  LittleArtifactRow,
} from "@/lib/supabase/types/little-artifacts";

const LITTLE_ARTIFACT_SELECT =
  "id, user_id, entry_date, year, title, note, image_url, created_at, updated_at";

function normalizeLittleArtifact(
  row: Record<string, unknown>,
): LittleArtifactRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    entry_date: row.entry_date as string,
    year: Number(row.year),
    title: row.title as string,
    note: row.note as string,
    image_url: typeof row.image_url === "string" ? row.image_url : null,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

export async function listLittleArtifacts(supabase: SupabaseClient) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("little_artifacts")
    .select(LITTLE_ARTIFACT_SELECT)
    .eq("user_id", user.id)
    .order("entry_date", { ascending: true });

  if (error) {
    logSupabaseError("listLittleArtifacts", error);
    return { data: null, error };
  }
  return {
    data: (data ?? []).map((row) =>
      normalizeLittleArtifact(row as Record<string, unknown>),
    ),
    error: null,
  };
}

export async function getLittleArtifactForDate(
  supabase: SupabaseClient,
  entryDate: string,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("little_artifacts")
    .select(LITTLE_ARTIFACT_SELECT)
    .eq("user_id", user.id)
    .eq("entry_date", entryDate)
    .maybeSingle();

  if (error) {
    logSupabaseError("getLittleArtifactForDate", error);
    return { data: null, error };
  }
  return {
    data: data
      ? normalizeLittleArtifact(data as Record<string, unknown>)
      : null,
    error: null,
  };
}

export async function upsertLittleArtifact(
  supabase: SupabaseClient,
  input: LittleArtifactInput,
) {
  const date = new Date(`${input.entry_date}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input.entry_date) ||
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== input.entry_date
  ) {
    return { data: null, error: { message: "Choose a valid artifact date." } };
  }

  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("little_artifacts")
    .upsert(
      {
        ...input,
        year: date.getUTCFullYear(),
        user_id: user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,entry_date" },
    )
    .select(LITTLE_ARTIFACT_SELECT)
    .single();

  if (error) {
    logSupabaseError("upsertLittleArtifact", error);
    return { data: null, error };
  }
  return {
    data: normalizeLittleArtifact(data as Record<string, unknown>),
    error: null,
  };
}
