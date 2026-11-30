import type { SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_STORAGE_CACHE_CONTROL } from "./cache-control";

export const HOME_LAB_IMAGES_BUCKET = "home-lab-images";

export function homeLabImageObjectPath(userId: string, fileId: string) {
  return `${userId}/${fileId}.webp`;
}

export async function uploadHomeLabImage(
  supabase: SupabaseClient,
  objectPath: string,
  file: File,
) {
  return supabase.storage.from(HOME_LAB_IMAGES_BUCKET).upload(objectPath, file, {
    contentType: "image/webp",
    cacheControl: SUPABASE_STORAGE_CACHE_CONTROL,
    upsert: true,
  });
}

export function getHomeLabImagePublicUrl(supabase: SupabaseClient, objectPath: string) {
  return supabase.storage.from(HOME_LAB_IMAGES_BUCKET).getPublicUrl(objectPath).data.publicUrl;
}
