import type { SupabaseClient } from "@supabase/supabase-js";

import { SUPABASE_STORAGE_CACHE_CONTROL } from "./cache-control";

export const HOME_BANNERS_BUCKET = "home-banners";

export function homeBannerObjectPath(userId: string) {
  return `${userId}/banner.webp`;
}

export async function uploadHomeBanner(
  supabase: SupabaseClient,
  objectPath: string,
  file: File,
) {
  return supabase.storage.from(HOME_BANNERS_BUCKET).upload(objectPath, file, {
    contentType: "image/webp",
    cacheControl: SUPABASE_STORAGE_CACHE_CONTROL,
    upsert: true,
  });
}

export function getHomeBannerPublicUrl(
  supabase: SupabaseClient,
  objectPath: string,
) {
  return supabase.storage
    .from(HOME_BANNERS_BUCKET)
    .getPublicUrl(objectPath).data.publicUrl;
}
