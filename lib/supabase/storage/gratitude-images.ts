import type { SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "../errors";
import { SUPABASE_STORAGE_CACHE_CONTROL } from "./cache-control";

export const GRATITUDE_IMAGES_BUCKET = "gratitude-images";

export function gratitudeImageObjectPath(userId: string, fileId: string) {
  return `${userId}/${fileId}.webp`;
}

export async function uploadGratitudeImage(
  supabase: SupabaseClient,
  objectPath: string,
  file: File,
) {
  const result = await supabase.storage
    .from(GRATITUDE_IMAGES_BUCKET)
    .upload(objectPath, file, {
      contentType: "image/webp",
      cacheControl: SUPABASE_STORAGE_CACHE_CONTROL,
      upsert: true,
    });

  if (result.error) {
    logSupabaseError("uploadGratitudeImage", result.error);
  }

  return result;
}

export function getGratitudeImagePublicUrl(
  supabase: SupabaseClient,
  objectPath: string,
) {
  const { data } = supabase.storage
    .from(GRATITUDE_IMAGES_BUCKET)
    .getPublicUrl(objectPath);

  return data.publicUrl;
}

export async function uploadGratitudeImageFromFile(
  supabase: SupabaseClient,
  userId: string,
  file: File,
  _entryId?: string,
) {
  const fileId = crypto.randomUUID();
  const objectPath = gratitudeImageObjectPath(userId, fileId);
  const upload = await uploadGratitudeImage(supabase, objectPath, file);
  if (upload.error) {
    return { publicUrl: null as string | null, error: upload.error };
  }
  return {
    publicUrl: getGratitudeImagePublicUrl(supabase, objectPath),
    error: null,
  };
}