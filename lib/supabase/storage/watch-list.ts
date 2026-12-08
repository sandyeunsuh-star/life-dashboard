import type { SupabaseClient } from "@supabase/supabase-js";

import { SUPABASE_STORAGE_CACHE_CONTROL } from "./cache-control";

export const WATCH_LIST_POSTERS_BUCKET = "watch-list-posters";

export function watchListPosterObjectPath(userId: string, posterId: string) {
  return `${userId}/${posterId}.webp`;
}

export async function uploadWatchListPoster(
  supabase: SupabaseClient,
  objectPath: string,
  file: File,
) {
  return supabase.storage
    .from(WATCH_LIST_POSTERS_BUCKET)
    .upload(objectPath, file, {
      contentType: "image/webp",
      cacheControl: SUPABASE_STORAGE_CACHE_CONTROL,
      upsert: true,
    });
}

export function getWatchListPosterPublicUrl(
  supabase: SupabaseClient,
  objectPath: string,
) {
  return supabase.storage
    .from(WATCH_LIST_POSTERS_BUCKET)
    .getPublicUrl(objectPath).data.publicUrl;
}

export async function removeWatchListPoster(
  supabase: SupabaseClient,
  objectPath: string,
) {
  return supabase.storage.from(WATCH_LIST_POSTERS_BUCKET).remove([objectPath]);
}
