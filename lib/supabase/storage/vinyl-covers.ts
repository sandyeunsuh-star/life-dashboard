import type { SupabaseClient } from "@supabase/supabase-js";

import { SUPABASE_STORAGE_CACHE_CONTROL } from "./cache-control";

export const VINYL_COVERS_BUCKET = "vinyl-covers";

export function vinylCoverObjectPath(userId: string, coverId: string) {
  return `${userId}/${coverId}.webp`;
}

export async function uploadVinylCover(
  supabase: SupabaseClient,
  objectPath: string,
  file: File,
) {
  return supabase.storage.from(VINYL_COVERS_BUCKET).upload(objectPath, file, {
    contentType: "image/webp",
    cacheControl: SUPABASE_STORAGE_CACHE_CONTROL,
    upsert: true,
  });
}

export function getVinylCoverPublicUrl(
  supabase: SupabaseClient,
  objectPath: string,
) {
  return supabase.storage
    .from(VINYL_COVERS_BUCKET)
    .getPublicUrl(objectPath).data.publicUrl;
}
