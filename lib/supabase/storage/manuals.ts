import type { SupabaseClient } from "@supabase/supabase-js";

import { manualPdfObjectPath } from "./manual-pdf-path";

export const MANUALS_BUCKET = "maintenance-manuals";

export { manualPdfObjectPath, storageSafePdfStem } from "./manual-pdf-path";

/** @deprecated Use manualPdfObjectPath with the original file name. */
export function manualObjectPath(userId: string, fileId: string) {
  return manualPdfObjectPath(userId, fileId, "manual.pdf");
}

export async function uploadManualPdf(
  supabase: SupabaseClient,
  objectPath: string,
  file: File,
) {
  return supabase.storage.from(MANUALS_BUCKET).upload(objectPath, file, {
    contentType: "application/pdf",
    upsert: true,
    metadata: {
      original_name: file.name,
    },
  });
}

export function getManualPdfPublicUrl(
  supabase: SupabaseClient,
  objectPath: string,
) {
  return supabase.storage
    .from(MANUALS_BUCKET)
    .getPublicUrl(objectPath).data.publicUrl;
}

export async function removeManualPdf(
  supabase: SupabaseClient,
  objectPath: string,
) {
  return supabase.storage.from(MANUALS_BUCKET).remove([objectPath]);
}

export async function removeManualPdfs(
  supabase: SupabaseClient,
  objectPaths: string[],
) {
  const paths = [...new Set(objectPaths.filter(Boolean))];
  if (paths.length === 0) return { data: null, error: null };
  return supabase.storage.from(MANUALS_BUCKET).remove(paths);
}
