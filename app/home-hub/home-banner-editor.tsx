"use client";

import imageCompression from "browser-image-compression";
import { ImagePlus, LoaderCircle, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  getHomeBannerPublicUrl,
  homeBannerObjectPath,
  uploadHomeBanner,
} from "@/lib/supabase/storage/home-banners";

const WARM_SWATCHES = [
  { name: "Warm Oat", color: "#EFECE6" },
  { name: "Sage Mist", color: "#DCE5DC" },
  { name: "Dusty Rose", color: "#EAD9D8" },
  { name: "Terracotta Clay", color: "#E5CFC2" },
  { name: "Slate Fog", color: "#DCE2E8" },
  { name: "Espresso", color: "#2C2520" },
] as const;

export function HomeBannerEditor({
  homeBannerUrl,
  homeBannerColor,
  onSave,
  onUploadedUrl,
}: {
  homeBannerUrl: string | null;
  homeBannerColor: string;
  onSave: (patch: {
    home_banner_url?: string | null;
    home_banner_color?: string;
  }) => Promise<void>;
  onUploadedUrl?: (url: string) => void;
}) {
  const supabase = useMemo(() => createBrowserClientInstance(), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const [draftColor, setDraftColor] = useState(homeBannerColor);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState("");

  const uploadFile = useCallback(async (file?: File) => {
    if (!file) return;
    if (
      !file.type.startsWith("image/") &&
      !/\.(heic|heif|jpg|jpeg|png|webp)$/i.test(file.name)
    ) {
      setError("Choose an image file for the home banner.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      let sourceFile = file;
      if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) {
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

      const compressed = await imageCompression(sourceFile, {
        maxWidthOrHeight: 1600,
        maxSizeMB: 0.8,
        useWebWorker: false,
        fileType: "image/webp",
      });
      const webp = new File(
        [compressed],
        "home-banner.webp",
        { type: "image/webp" },
      );
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user) {
        throw new Error(formatSupabaseError(authError ?? "Not signed in."));
      }
      const path = homeBannerObjectPath(auth.user.id);
      const upload = await uploadHomeBanner(supabase, path, webp);
      if (upload.error) throw upload.error;
      const publicUrl = getHomeBannerPublicUrl(supabase, path);
      onUploadedUrl?.(publicUrl);
      await onSave({ home_banner_url: publicUrl });
    } catch (uploadError) {
      setError(`Could not upload banner: ${formatSupabaseError(uploadError)}`);
    } finally {
      setBusy(false);
    }
  }, [onSave, onUploadedUrl, supabase]);

  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const image = Array.from(event.clipboardData?.items ?? [])
        .filter((item) => item.type.startsWith("image/"))
        .map((item) => item.getAsFile())
        .find((file): file is File => Boolean(file));
      if (!image) return;
      event.preventDefault();
      void uploadFile(image);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [uploadFile]);

  async function saveColor(color = draftColor) {
    if (!/^#[0-9a-f]{6}$/i.test(color)) {
      setError("Choose a valid six-digit hex color.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSave({ home_banner_color: color });
    } catch (saveError) {
      setError(formatSupabaseError(saveError));
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto() {
    setBusy(true);
    setError("");
    try {
      onUploadedUrl?.("");
      await onSave({ home_banner_url: null });
    } catch (saveError) {
      setError(formatSupabaseError(saveError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-stone-200 bg-white/95 p-3.5 text-zinc-900 shadow-lg">
      <div>
        <p className="text-[10px] font-semibold tracking-wide text-stone-700 uppercase">
          Banner color
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {WARM_SWATCHES.map((swatch) => (
            <button
              key={swatch.color}
              type="button"
              onClick={() => {
                setDraftColor(swatch.color);
                void saveColor(swatch.color);
              }}
              disabled={busy}
              aria-label={`Use ${swatch.name}`}
              aria-pressed={homeBannerColor.toLowerCase() === swatch.color.toLowerCase()}
              title={swatch.name}
              className={`size-7 rounded-full border border-stone-300 transition hover:scale-105 disabled:opacity-50 ${
                homeBannerColor.toLowerCase() === swatch.color.toLowerCase()
                  ? "ring-2 ring-amber-700 ring-offset-2"
                  : ""
              }`}
              style={{ backgroundColor: swatch.color }}
            />
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <label className="flex items-center gap-2 text-[10px] text-stone-600">
            Custom hex
            <input
              type="color"
              value={draftColor}
              onChange={(event) => setDraftColor(event.target.value)}
              className="size-8 cursor-pointer rounded-md border border-stone-200 bg-white p-0.5"
              aria-label="Choose a custom banner color"
              disabled={busy}
            />
          </label>
          <span className="font-mono text-[10px] text-stone-500">{draftColor.toUpperCase()}</span>
          <button
            type="button"
            onClick={() => void saveColor()}
            disabled={busy || draftColor.toLowerCase() === homeBannerColor.toLowerCase()}
            className="ml-auto rounded-full border border-stone-200 px-3 py-1.5 text-[10px] font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40"
          >
            Apply
          </button>
        </div>
      </div>

      <div className="border-t border-stone-100 pt-3">
        <p className="text-[10px] font-semibold tracking-wide text-stone-700 uppercase">
          Banner photo
        </p>
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragOver(false);
            void uploadFile(event.dataTransfer.files[0]);
          }}
          className={`mt-2 flex items-center gap-3 rounded-lg border border-dashed p-2 transition ${
            dragOver ? "border-amber-700 bg-amber-50" : "border-stone-300 bg-stone-50/60"
          }`}
        >
          {homeBannerUrl ? (
            <img
              src={homeBannerUrl}
              alt="Current home banner"
              className="h-12 w-20 rounded-md object-cover"
            />
          ) : (
            <span className="flex h-12 w-20 shrink-0 items-center justify-center rounded-md bg-stone-100 text-stone-400">
              {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <ImagePlus className="size-4" aria-hidden />}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-medium text-stone-700">
              {busy ? "Preparing and saving…" : "Upload, drop, or paste"}
            </p>
            <p className="mt-0.5 text-[9px] text-stone-500">
              WebP · up to 1600px · ⌘/Ctrl + V
            </p>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,.heic,.heif"
            className="sr-only"
            onChange={(event) => {
              void uploadFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="rounded-full border border-stone-200 bg-white px-3 py-1.5 text-[10px] font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            Choose
          </button>
        </div>
        {homeBannerUrl ? (
          <button
            type="button"
            onClick={() => void removePhoto()}
            disabled={busy}
            className="mt-2 inline-flex items-center gap-1.5 text-[10px] font-medium text-stone-600 hover:text-rose-700 disabled:opacity-40"
          >
            <Trash2 className="size-3" aria-hidden />
            Remove Photo
          </button>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[10px] leading-relaxed text-rose-800">
          {error}
        </p>
      ) : null}
    </div>
  );
}
