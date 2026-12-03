import type { SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "../errors";
import { requireAuthUser } from "../require-auth-user";
import { removeManualPdf } from "../storage/manuals";
import type { Manual, UpsertManualInput } from "../types/manuals";

const MANUAL_SELECT =
  "id, user_id, title, brand, model_number, category, room, purchase_date, warranty_notes, notes, pdf_url, pdf_path, file_size_bytes, created_at, updated_at";

export async function fetchManuals(supabase: SupabaseClient) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: [] as Manual[], error: authError };

  const result = await supabase
    .from("manuals")
    .select(MANUAL_SELECT)
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
    .returns<Manual[]>();

  if (result.error) logSupabaseError("fetchManuals", result.error);
  return result;
}

export async function upsertManual(
  supabase: SupabaseClient,
  input: UpsertManualInput,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const title = input.title.trim();
  if (!title) {
    return {
      data: null,
      error: { message: "Item title is required.", code: "validation_error" },
    };
  }

  const now = new Date().toISOString();
  const payload = {
    user_id: user.id,
    title,
    brand: input.brand.trim() || null,
    model_number: input.model_number.trim() || null,
    category: input.category,
    room: input.room.trim() || null,
    purchase_date: input.purchase_date || null,
    warranty_notes: input.warranty_notes.trim() || null,
    notes: input.notes.trim() || null,
    pdf_url: input.pdf_url,
    pdf_path: input.pdf_path,
    file_size_bytes: input.file_size_bytes,
    updated_at: now,
  };

  const result = input.id
    ? await supabase
        .from("manuals")
        .update(payload)
        .eq("id", input.id)
        .eq("user_id", user.id)
        .select(MANUAL_SELECT)
        .single()
        .returns<Manual>()
    : await supabase
        .from("manuals")
        .insert(payload)
        .select(MANUAL_SELECT)
        .single()
        .returns<Manual>();

  if (result.error) logSupabaseError("upsertManual", result.error);
  return result;
}

export async function deleteManual(
  supabase: SupabaseClient,
  manual: Manual,
): Promise<{ deleted: boolean; error: unknown | null }> {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { deleted: false, error: authError };

  const result = await supabase
    .from("manuals")
    .delete()
    .eq("id", manual.id)
    .eq("user_id", user.id);
  if (result.error) {
    logSupabaseError("deleteManual", result.error);
    return { deleted: false, error: result.error };
  }

  const storageResult = await removeManualPdf(supabase, manual.pdf_path);
  if (storageResult.error) {
    logSupabaseError("deleteManual PDF", storageResult.error);
    return { deleted: true, error: storageResult.error };
  }

  return { deleted: true, error: null };
}
