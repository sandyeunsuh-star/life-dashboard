"use client";

import imageCompression from "browser-image-compression";
import { ImagePlus, Trash2 } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

type NaturalDyePhotoFieldProps = {
  active: boolean;
  photoUrl: string | null;
  onPhotoUrlChange: (url: string | null) => void;
  onPhotoFileChange: (file: File | null) => void;
  onProcessingChange: (processing: boolean) => void;
};

export function NaturalDyePhotoField({
  active,
  photoUrl,
  onPhotoUrlChange,
  onPhotoFileChange,
  onProcessingChange,
}: NaturalDyePhotoFieldProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const releasePreview = useCallback(() => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setPreviewUrl(null);
  }, []);

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  const applyFile = useCallback(async (file: File) => {
    const supported =
      file.type.startsWith("image/") ||
      /\.(heic|heif|jpg|jpeg|png|webp|gif)$/i.test(file.name);
    if (!supported) {
      setError("Choose an image file for the skein photo.");
      return;
    }

    setProcessing(true);
    onProcessingChange(true);
    setError(null);
    try {
      let source = file;
      if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) {
        const { heicTo } = await import("heic-to");
        const jpeg = await heicTo({
          blob: file,
          type: "image/jpeg",
          quality: 0.9,
        });
        source = new File(
          [jpeg],
          file.name.replace(/\.(heic|heif)$/i, ".jpg"),
          { type: "image/jpeg" },
        );
      }

      const compressed = await imageCompression(source, {
        maxWidthOrHeight: 1600,
        maxSizeMB: 0.6,
        useWebWorker: false,
        fileType: "image/webp",
      });
      const webp = new File([compressed], "skein.webp", {
        type: "image/webp",
      });
      releasePreview();
      const nextPreviewUrl = URL.createObjectURL(webp);
      previewRef.current = nextPreviewUrl;
      setPreviewUrl(nextPreviewUrl);
      onPhotoFileChange(webp);
      onPhotoUrlChange(null);
    } catch (conversionError) {
      setError(
        conversionError instanceof Error
          ? conversionError.message
          : "Could not prepare that image.",
      );
    } finally {
      setProcessing(false);
      onProcessingChange(false);
    }
  }, [onPhotoFileChange, onPhotoUrlChange, onProcessingChange, releasePreview]);

  useEffect(() => {
    if (!active) return;
    function onPaste(event: ClipboardEvent) {
      for (const item of event.clipboardData?.items ?? []) {
        if (!item.type.startsWith("image/")) continue;
        const file = item.getAsFile();
        if (!file) continue;
        event.preventDefault();
        void applyFile(file);
        return;
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [active, applyFile]);

  const previewSrc = previewUrl ?? photoUrl;

  function removePhoto() {
    releasePreview();
    onPhotoFileChange(null);
    onPhotoUrlChange(null);
    setError(null);
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-zinc-600">Photo attachment</p>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          const file = event.dataTransfer.files[0];
          if (file) void applyFile(file);
        }}
        className={`flex min-h-32 items-center justify-center rounded-xl border border-dashed p-3 transition ${
          dragOver
            ? "border-zinc-500 bg-zinc-100"
            : "border-zinc-200 bg-zinc-50"
        }`}
      >
        {previewSrc ? (
          <div className="relative h-36 w-full max-w-64 overflow-hidden rounded-lg border border-zinc-200 bg-white">
            <Image
              src={previewSrc}
              alt="Skein photo preview"
              fill
              unoptimized
              loading="lazy"
              sizes="256px"
              className="object-cover"
            />
            <button
              type="button"
              onClick={removePhoto}
              aria-label="Remove skein photo"
              className="absolute right-2 top-2 rounded-full border border-zinc-200 bg-white/95 p-1.5 text-zinc-600 shadow-sm hover:text-red-600"
            >
              <Trash2 className="size-3.5" aria-hidden />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={processing}
            className="flex min-h-24 w-full flex-col items-center justify-center gap-2 rounded-lg text-xs text-zinc-500 transition hover:bg-white disabled:opacity-50"
          >
            <ImagePlus className="size-5" aria-hidden />
            {processing
              ? "Preparing photo…"
              : "Drop, paste, or choose a skein photo"}
          </button>
        )}
      </div>
      {error ? (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      ) : null}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void applyFile(file);
          event.target.value = "";
        }}
      />
    </div>
  );
}
