import type { SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "../errors";
import { SUPABASE_STORAGE_CACHE_CONTROL } from "./cache-control";

export const LIFE_MEMORY_IMAGES_BUCKET = "life-memory-images";

export function lifeMemoryImageObjectPath(userId: string, fileId: string) {
  return `${userId}/${fileId}.webp`;
}

export async function uploadLifeMemoryImage(
  supabase: SupabaseClient,
  objectPath: string,
  file: File,
) {
  const result = await supabase.storage
    .from(LIFE_MEMORY_IMAGES_BUCKET)
    .upload(objectPath, file, {
      contentType: "image/webp",
      cacheControl: SUPABASE_STORAGE_CACHE_CONTROL,
      upsert: true,
    });

  if (result.error) {
    logSupabaseError("uploadLifeMemoryImage", result.error);
  }

  return result;
}

export function getLifeMemoryImagePublicUrl(
  supabase: SupabaseClient,
  objectPath: string,
) {
  const { data } = supabase.storage
    .from(LIFE_MEMORY_IMAGES_BUCKET)
    .getPublicUrl(objectPath);

  return data.publicUrl;
}

export async function uploadLifeMemoryImageFromFile(
  supabase: SupabaseClient,
  userId: string,
  file: File,
) {
  const fileId = crypto.randomUUID();
  const objectPath = lifeMemoryImageObjectPath(userId, fileId);
  const upload = await uploadLifeMemoryImage(supabase, objectPath, file);
  if (upload.error) {
    return { publicUrl: null as string | null, error: upload.error };
  }
  return {
    publicUrl: getLifeMemoryImagePublicUrl(supabase, objectPath),
    error: null,
  };
}