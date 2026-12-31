import type { SupabaseClient } from "@supabase/supabase-js";

import { formatSupabaseError, logSupabaseError } from "../errors";
import { resolveManualFiles } from "../manual-files";
import { removeManualPdfs } from "../storage/manuals";
import type { Manual, ManualFile, UpsertManualInput } from "../types/manuals";
import { requireAuthUser } from "../require-auth-user";

const MANUAL_SELECT_BASE =
  "id, user_id, title, brand, model_number, category, room, purchase_date, warranty_notes, notes, pdf_url, pdf_path, file_size_bytes, created_at, updated_at";

const MANUAL_SELECT_WITH_FILES = `${MANUAL_SELECT_BASE}, manual_files`;

function normalizeManual(row: Manual, manualFiles?: ManualFile[]): Manual {
  const files =
    manualFiles ??
    (Array.isArray(row.manual_files) ? row.manual_files : []);
  return {
    ...row,
    manual_files: files,
  };
}

function missingManualFilesColumn(error: unknown): boolean {
  const text = formatSupabaseError(error).toLowerCase();
  return text.includes("manual_files");
}

const MIGRATION_HINT =
  "Run supabase/manuals-multi-pdf.sql in the Supabase SQL Editor, then wait a few seconds for the API schema cache to refresh.";

export async function fetchManuals(supabase: SupabaseClient) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: [] as Manual[], error: authError };

  let result = await supabase
    .from("manuals")
    .select(MANUAL_SELECT_WITH_FILES)
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
    .returns<Manual[]>();

  if (result.error && missingManualFilesColumn(result.error)) {
    result = await supabase
      .from("manuals")
      .select(MANUAL_SELECT_BASE)
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false })
      .returns<Manual[]>();
  }

  if (result.error) logSupabaseError("fetchManuals", result.error);
  if (result.data) {
    return {
      ...result,
      data: result.data.map((row) => normalizeManual(row as Manual, [])),
    };
  }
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
  const basePayload = {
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

  async function runUpsert(
    payload: Record<string, unknown>,
    select: string,
  ) {
    if (input.id) {
      return supabase
        .from("manuals")
        .update(payload)
        .eq("id", input.id)
        .eq("user_id", user!.id)
        .select(select)
        .single()
        .returns<Manual>();
    }
    return supabase
      .from("manuals")
      .insert(payload)
      .select(select)
      .single()
      .returns<Manual>();
  }

  let payload: Record<string, unknown> = {
    ...basePayload,
    manual_files: input.manual_files,
  };
  let select = MANUAL_SELECT_WITH_FILES;
  let result = await runUpsert(payload, select);

  if (result.error && missingManualFilesColumn(result.error)) {
    if (input.manual_files.length > 1) {
      const err = {
        message: `This manual has ${input.manual_files.length} PDFs, but the database is missing the manual_files column. ${MIGRATION_HINT}`,
        code: "schema_migration_required",
      };
      logSupabaseError("upsertManual", err);
      return { data: null, error: err };
    }
    payload = { ...basePayload };
    select = MANUAL_SELECT_BASE;
    result = await runUpsert(payload, select);
    if (!result.error && result.data) {
      result = {
        ...result,
        data: normalizeManual(result.data, input.manual_files),
      };
    }
  }

  if (result.error) logSupabaseError("upsertManual", result.error);
  if (result.data && select === MANUAL_SELECT_WITH_FILES) {
    return { ...result, data: normalizeManual(result.data) };
  }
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

  const paths = resolveManualFiles(manual).map((f) => f.path);
  const storageResult = await removeManualPdfs(supabase, paths);
  if (storageResult.error) {
    logSupabaseError("deleteManual PDF", storageResult.error);
    return { deleted: true, error: storageResult.error };
  }

  return { deleted: true, error: null };
}