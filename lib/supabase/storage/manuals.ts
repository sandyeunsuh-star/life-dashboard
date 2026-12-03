import type { SupabaseClient } from "@supabase/supabase-js";

export const MANUALS_BUCKET = "maintenance-manuals";

export function manualObjectPath(userId: string, fileId: string) {
  return `${userId}/${fileId}.pdf`;
}

export async function uploadManualPdf(
  supabase: SupabaseClient,
  objectPath: string,
  file: File,
) {
  return supabase.storage.from(MANUALS_BUCKET).upload(objectPath, file, {
    contentType: "application/pdf",
    upsert: true,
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
