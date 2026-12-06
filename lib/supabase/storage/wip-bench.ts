import imageCompression from "browser-image-compression";
import type { SupabaseClient } from "@supabase/supabase-js";

export const WIP_BENCH_IMAGES_BUCKET = "wip-bench-images";

export async function compressWipBenchImage(file: File): Promise<File> {
  return imageCompression(file, {
    maxWidthOrHeight: 1200,
    useWebWorker: true,
    fileType: "image/webp",
    initialQuality: 0.88,
  });
}

export async function uploadWipBenchImage(
  supabase: SupabaseClient,
  userId: string,
  sourceFile: File,
) {
  const file = await compressWipBenchImage(sourceFile);
  const objectPath = `${userId}/${crypto.randomUUID()}.webp`;
  const { error } = await supabase.storage
    .from(WIP_BENCH_IMAGES_BUCKET)
    .upload(objectPath, file, {
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: true,
    });
  if (error) return { data: null, error };
  const imageUrl = supabase.storage
    .from(WIP_BENCH_IMAGES_BUCKET)
    .getPublicUrl(objectPath).data.publicUrl;
  return { data: { imageUrl, objectPath }, error: null };
}
