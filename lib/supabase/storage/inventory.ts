import imageCompression from "browser-image-compression";
import type { SupabaseClient } from "@supabase/supabase-js";

export const INVENTORY_IMAGES_BUCKET = "inventory-images";

export async function compressInventoryImage(file: File): Promise<File> {
  return imageCompression(file, {
    maxWidthOrHeight: 1200,
    useWebWorker: true,
    fileType: "image/webp",
    initialQuality: 0.88,
  });
}

export async function uploadInventoryImage(
  supabase: SupabaseClient,
  userId: string,
  sourceFile: File,
) {
  const file = await compressInventoryImage(sourceFile);
  const objectPath = `${userId}/${crypto.randomUUID()}.webp`;
  const { error } = await supabase.storage
    .from(INVENTORY_IMAGES_BUCKET)
    .upload(objectPath, file, {
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: true,
    });
  if (error) return { data: null, error };
  const imageUrl = supabase.storage
    .from(INVENTORY_IMAGES_BUCKET)
    .getPublicUrl(objectPath).data.publicUrl;
  return { data: { imageUrl, objectPath }, error: null };
}
