import type { SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "@/lib/supabase/errors";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import type {
  NaturalDyeBatchInput,
  NaturalDyeBatchRow,
} from "@/lib/supabase/types/natural-dye";

const BATCH_SELECT =
  "id, user_id, title, dye_source, dye_form, fiber_type, wof_grams, mordant_pct, mordant_type, cream_of_tartar_pct, dye_pct, modifier_pct, modifier_type, swatch_hex, batch_date, vat_notes, photo_url, created_at, updated_at";

function nullableText(value: string | null | undefined): string | null {
  return value?.trim() || null;
}

function normalizeBatch(row: Record<string, unknown>): NaturalDyeBatchRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    title: row.title as string,
    dye_source: row.dye_source as string,
    dye_form: row.dye_form as string,
    fiber_type: row.fiber_type as NaturalDyeBatchRow["fiber_type"],
    wof_grams: Number(row.wof_grams),
    mordant_pct: Number(row.mordant_pct),
    mordant_type: row.mordant_type as NaturalDyeBatchRow["mordant_type"],
    cream_of_tartar_pct: Number(row.cream_of_tartar_pct),
    dye_pct: Number(row.dye_pct),
    modifier_pct: Number(row.modifier_pct),
    modifier_type: row.modifier_type as NaturalDyeBatchRow["modifier_type"],
    swatch_hex: row.swatch_hex as string,
    batch_date: row.batch_date as string,
    vat_notes: typeof row.vat_notes === "string" ? row.vat_notes : null,
    photo_url: typeof row.photo_url === "string" ? row.photo_url : null,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

function validBatch(input: NaturalDyeBatchInput) {
  return (
    input.title.trim().length > 0 &&
    input.dye_source.trim().length > 0 &&
    input.wof_grams > 0 &&
    [
      input.mordant_pct,
      input.cream_of_tartar_pct,
      input.dye_pct,
      input.modifier_pct,
    ].every((value) => Number.isFinite(value) && value >= 0) &&
    /^#[0-9a-f]{6}$/i.test(input.swatch_hex) &&
    Boolean(input.batch_date)
  );
}

export async function listNaturalDyeBatches(supabase: SupabaseClient) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("natural_dye_batches")
    .select(BATCH_SELECT)
    .eq("user_id", user.id)
    .order("batch_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    logSupabaseError("listNaturalDyeBatches", error);
    return { data: null, error };
  }
  return {
    data: (data ?? []).map((row) =>
      normalizeBatch(row as Record<string, unknown>),
    ),
    error: null,
  };
}

export async function createNaturalDyeBatch(
  supabase: SupabaseClient,
  input: NaturalDyeBatchInput,
) {
  if (!validBatch(input)) {
    return { data: null, error: { message: "Check the dye batch details." } };
  }
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("natural_dye_batches")
    .insert({
      ...input,
      user_id: user.id,
      title: input.title.trim(),
      dye_source: input.dye_source.trim(),
      vat_notes: nullableText(input.vat_notes),
      photo_url: nullableText(input.photo_url),
    })
    .select(BATCH_SELECT)
    .single();

  if (error) {
    logSupabaseError("createNaturalDyeBatch", error);
    return { data: null, error };
  }
  return {
    data: normalizeBatch(data as Record<string, unknown>),
    error: null,
  };
}

export async function updateNaturalDyeBatch(
  supabase: SupabaseClient,
  id: string,
  input: NaturalDyeBatchInput,
) {
  if (!validBatch(input)) {
    return { data: null, error: { message: "Check the dye batch details." } };
  }
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("natural_dye_batches")
    .update({
      ...input,
      title: input.title.trim(),
      dye_source: input.dye_source.trim(),
      vat_notes: nullableText(input.vat_notes),
      photo_url: nullableText(input.photo_url),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(BATCH_SELECT)
    .single();

  if (error) {
    logSupabaseError("updateNaturalDyeBatch", error);
    return { data: null, error };
  }
  return {
    data: normalizeBatch(data as Record<string, unknown>),
    error: null,
  };
}

export async function deleteNaturalDyeBatch(
  supabase: SupabaseClient,
  id: string,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };

  const { error } = await supabase
    .from("natural_dye_batches")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) logSupabaseError("deleteNaturalDyeBatch", error);
  return { error };
}
