import imageCompression from "browser-image-compression";
import type { SupabaseClient } from "@supabase/supabase-js";

export const INSPO_GALLERY_IMAGES_BUCKET = "inspo-gallery-images";
export const MAX_INSPO_UPLOADS = 20;

export async function computeFileSha256(file: File | Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function compressInspoImage(file: File): Promise<File> {
  const isHeic =
    /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
  let sourceFile = file;
  if (isHeic) {
    const { heicTo } = await import("heic-to");
    const jpeg = await heicTo({
      blob: file,
      type: "image/jpeg",
      quality: 0.9,
    });
    sourceFile = new File(
      [jpeg],
      file.name.replace(/\.(heic|heif)$/i, ".jpg"),
      { type: "image/jpeg" },
    );
  }
  return imageCompression(sourceFile, {
    maxWidthOrHeight: 1400,
    useWebWorker: true,
    fileType: "image/webp",
    initialQuality: 0.88,
  });
}

export async function uploadInspoGalleryImages(
  supabase: SupabaseClient,
  userId: string,
  sourceFiles: File[],
) {
  if (!sourceFiles.length || sourceFiles.length > MAX_INSPO_UPLOADS) {
    throw new Error(`Choose between 1 and ${MAX_INSPO_UPLOADS} screenshots.`);
  }
  if (
    sourceFiles.some(
      (file) =>
        !file.type.startsWith("image/") &&
        !/\.(heic|heif)$/i.test(file.name),
    )
  ) {
    throw new Error("Every selected file must be an image.");
  }

  const uploaded: { imageUrl: string; imagePath: string }[] = [];
  for (const sourceFile of sourceFiles) {
    const file = await compressInspoImage(sourceFile);
    const imagePath = `${userId}/${crypto.randomUUID()}.webp`;
    const { error } = await supabase.storage
      .from(INSPO_GALLERY_IMAGES_BUCKET)
      .upload(imagePath, file, {
        contentType: "image/webp",
        cacheControl: "31536000",
        upsert: true,
      });
    if (error) {
      if (uploaded.length) {
        const { error: cleanupError } = await supabase.storage
          .from(INSPO_GALLERY_IMAGES_BUCKET)
          .remove(uploaded.map((image) => image.imagePath));
        if (cleanupError) {
          console.error("[inspo-gallery] could not clean up partial uploads:", cleanupError);
        }
      }
      throw error;
    }
    uploaded.push({
      imagePath,
      imageUrl: supabase.storage
        .from(INSPO_GALLERY_IMAGES_BUCKET)
        .getPublicUrl(imagePath).data.publicUrl,
    });
  }
  return uploaded;
}

export async function deleteInspoGalleryImage(
  supabase: SupabaseClient,
  imagePath: string,
) {
  const { error } = await supabase.storage
    .from(INSPO_GALLERY_IMAGES_BUCKET)
    .remove([imagePath]);
  return { error };
}
