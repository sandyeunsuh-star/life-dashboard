import imageCompression from "browser-image-compression";
import type { SupabaseClient } from "@supabase/supabase-js";

import { uploadLifeMemoryImageFromFile } from "@/lib/supabase/storage/memory-images";

export function sanitizeImageFilename(name: string) {
  const base = name
    .replace(/\.[^.]+$/, "")
    .replace(/[^\x20-\x7E]/g, "_")
    .replace(/[/\\?%*:|"<>]/g, "_")
    .replace(/_+/g, "_")
    .trim();
  return (base || "feed-photo").slice(0, 80);
}

const IMAGE_COMPRESSION_OPTS = {
  maxSizeMB: 0.85,
  maxWidthOrHeight: 1600,
  useWebWorker: true,
  fileType: "image/webp" as const,
};

export async function compressMicroPostImage(file: File) {
  const compressed = await imageCompression(file, IMAGE_COMPRESSION_OPTS);
  const safeName = `${sanitizeImageFilename(file.name)}.webp`;
  return new File([compressed], safeName, {
    type: compressed.type || "image/webp",
  });
}

export async function uploadMicroPostPhoto(
  supabase: SupabaseClient,
  userId: string,
  file: File,
) {
  const webp = await compressMicroPostImage(file);
  return uploadLifeMemoryImageFromFile(supabase, userId, webp);
}