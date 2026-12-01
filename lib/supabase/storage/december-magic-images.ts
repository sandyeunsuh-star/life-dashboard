import type { SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "../errors";

export const DECEMBER_MAGIC_IMAGES_BUCKET = "december-magic-images";

export function decemberMagicImageObjectPath(userId: string, fileId: string) {
  return `${userId}/${fileId}.webp`;
}

export async function uploadDecemberMagicImageFromFile(
  supabase: SupabaseClient,
  userId: string,
  file: File,
) {
  const objectPath = decemberMagicImageObjectPath(userId, crypto.randomUUID());
  const { error } = await supabase.storage
    .from(DECEMBER_MAGIC_IMAGES_BUCKET)
    .upload(objectPath, file, {
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: true,
    });

  if (error) {
    logSupabaseError("uploadDecemberMagicImageFromFile", error);
    return { publicUrl: null, error };
  }

  const { data } = supabase.storage
    .from(DECEMBER_MAGIC_IMAGES_BUCKET)
    .getPublicUrl(objectPath);
  return { publicUrl: data.publicUrl, error: null };
}

export async function uploadDecemberMagicMoviePosterFromFile(
  supabase: SupabaseClient,
  userId: string,
  file: File,
) {
  const objectPath = `${userId}/movies/${crypto.randomUUID()}.webp`;
  const { error } = await supabase.storage
    .from(DECEMBER_MAGIC_IMAGES_BUCKET)
    .upload(objectPath, file, {
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: true,
    });

  if (error) {
    logSupabaseError("uploadDecemberMagicMoviePosterFromFile", error);
    return { publicUrl: null, error };
  }

  const { data } = supabase.storage
    .from(DECEMBER_MAGIC_IMAGES_BUCKET)
    .getPublicUrl(objectPath);
  return { publicUrl: data.publicUrl, error: null };
}
