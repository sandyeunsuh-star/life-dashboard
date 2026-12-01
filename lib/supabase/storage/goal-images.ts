import type { SupabaseClient } from "@supabase/supabase-js";

import { SUPABASE_STORAGE_CACHE_CONTROL } from "./cache-control";

export const GOAL_IMAGES_BUCKET = "goal-images";

export function goalImageObjectPath(userId: string, imageId: string) {
  return `${userId}/${imageId}.webp`;
}

export async function uploadGoalImage(
  supabase: SupabaseClient,
  objectPath: string,
  file: File,
) {
  return supabase.storage.from(GOAL_IMAGES_BUCKET).upload(objectPath, file, {
    contentType: "image/webp",
    cacheControl: SUPABASE_STORAGE_CACHE_CONTROL,
    upsert: true,
  });
}

export function getGoalImagePublicUrl(
  supabase: SupabaseClient,
  objectPath: string,
) {
  return supabase.storage.from(GOAL_IMAGES_BUCKET).getPublicUrl(objectPath).data
    .publicUrl;
}
