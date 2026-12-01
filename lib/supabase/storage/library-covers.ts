import type { SupabaseClient } from "@supabase/supabase-js";

import { SUPABASE_STORAGE_CACHE_CONTROL } from "./cache-control";

export const LIBRARY_COVERS_BUCKET = "library-covers";

export function libraryCoverObjectPath(userId: string, coverId: string) {
  return `${userId}/${coverId}.webp`;
}

export async function uploadLibraryCover(
  supabase: SupabaseClient,
  objectPath: string,
  file: File,
) {
  return supabase.storage.from(LIBRARY_COVERS_BUCKET).upload(objectPath, file, {
    contentType: "image/webp",
    cacheControl: SUPABASE_STORAGE_CACHE_CONTROL,
    upsert: true,
  });
}

export function getLibraryCoverPublicUrl(
  supabase: SupabaseClient,
  objectPath: string,
) {
  return supabase.storage
    .from(LIBRARY_COVERS_BUCKET)
    .getPublicUrl(objectPath).data.publicUrl;
}
