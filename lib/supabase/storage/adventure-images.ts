import type { SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_STORAGE_CACHE_CONTROL } from "./cache-control";

export const ADVENTURE_IMAGES_BUCKET = "adventure-images";

export function adventureImageObjectPath(userId: string, fileId: string) {
  return `${userId}/${fileId}.webp`;
}

export async function uploadAdventureImage(supabase: SupabaseClient, objectPath: string, file: File) {
  return supabase.storage.from(ADVENTURE_IMAGES_BUCKET).upload(objectPath, file, {
    contentType: "image/webp",
    cacheControl: SUPABASE_STORAGE_CACHE_CONTROL,
    upsert: true,
  });
}

export function getAdventureImagePublicUrl(supabase: SupabaseClient, objectPath: string) {
  return supabase.storage.from(ADVENTURE_IMAGES_BUCKET).getPublicUrl(objectPath).data.publicUrl;
}
