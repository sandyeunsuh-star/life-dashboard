import type { SupabaseClient } from "@supabase/supabase-js";

import { SUPABASE_STORAGE_CACHE_CONTROL } from "./cache-control";

export const APOTHECARY_IMAGES_BUCKET = "apothecary-images";

export function apothecaryImageObjectPath(userId: string, fileId: string) {
  return `${userId}/${fileId}.webp`;
}

export async function uploadApothecaryImage(
  supabase: SupabaseClient,
  objectPath: string,
  file: File,
) {
  return supabase.storage.from(APOTHECARY_IMAGES_BUCKET).upload(objectPath, file, {
    contentType: "image/webp",
    cacheControl: SUPABASE_STORAGE_CACHE_CONTROL,
    upsert: true,
  });
}

export function getApothecaryImagePublicUrl(
  supabase: SupabaseClient,
  objectPath: string,
) {
  return supabase.storage
    .from(APOTHECARY_IMAGES_BUCKET)
    .getPublicUrl(objectPath).data.publicUrl;
}
