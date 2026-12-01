import type { SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "@/lib/supabase/errors";

export const DYE_STUDIO_IMAGES_BUCKET = "dye-studio-images";

export async function uploadNaturalDyeImageFromFile(
  supabase: SupabaseClient,
  userId: string,
  file: File,
) {
  const objectPath = `${userId}/${crypto.randomUUID()}.webp`;
  const { error } = await supabase.storage
    .from(DYE_STUDIO_IMAGES_BUCKET)
    .upload(objectPath, file, {
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: true,
    });

  if (error) {
    logSupabaseError("uploadNaturalDyeImageFromFile", error);
    return { publicUrl: null, error };
  }

  const { data } = supabase.storage
    .from(DYE_STUDIO_IMAGES_BUCKET)
    .getPublicUrl(objectPath);
  return { publicUrl: data.publicUrl, error: null };
}
