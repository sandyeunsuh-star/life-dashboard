"use client";

import imageCompression from "browser-image-compression";
import { ImagePlus, Trash2 } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

type GratitudePhotoFieldProps = {
  active: boolean;
  photoUrl: string | null;
  pendingFile: File | null;
  onPhotoUrlChange: (url: string | null) => void;
  onPendingFileChange: (file: File | null) => void;
};

export function GratitudePhotoField({
  active,
  photoUrl,
  pendingFile,
  onPhotoUrlChange,
  onPendingFileChange,
}: GratitudePhotoFieldProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [blobPreview, setBlobPreview] = useState<string | null>(null);
  const [converting, setConverting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingFile) {
      setBlobPreview(null);
      return;
    }
    const url = URL.createObjectURL(pendingFile);
    setBlobPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingFile]);

  const previewSrc = blobPreview ?? photoUrl;

  const applyFile = useCallback(async (file: File) => { if (!file.type.startsWith("image/") && !/\.(heic|heif|jpg|jpeg|png|webp|gif)$/i.test(file.name)) return; let src = file; if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) { try { const { heicTo } = await import("heic-to"); const b = await heicTo({ blob: file, type: "image/jpeg", quality: 0.9 }); src = new File([b], file.name.replace(/\.(heic|heif)$/i, ".jpg"), { type: "image/jpeg" }); } catch (e) { alert("Could not convert HEIC: " + (e instanceof Error ? e.message : JSON.stringify(e))); return; } } try { const c = await imageCompression(src, { maxWidthOrHeight: 1600, maxSizeMB: 0.45, useWebWorker: false, fileType: "image/webp" }); onPendingFileChange(new File([c], "photo.webp", { type: "image/webp" })); } catch { onPendingFileChange(src); } }, [onPendingFileChange]);

  useEffect(() => {
    if (!active) return;
    function onPaste(event: ClipboardEvent) {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            void applyFile(file);
            return;
          }
        }
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [active, applyFile]);

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-zinc-500">Photo (optional)</p>
      <div
        className={`flex flex-wrap items-start gap-3 rounded-lg border border-dashed p-3 ${
          dragOver ? "border-zinc-400 bg-zinc-50" : "border-zinc-200 bg-white"
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void applyFile(file);
        }}
      >
        {previewSrc ? (
          <figure className="relative size-24 overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50">
            <Image
              src={previewSrc}
              alt=""
              fill
              className="object-cover"
              sizes="96px"
              loading="lazy"
              unoptimized
            />
            <button
              type="button"
              onClick={() => {
                onPhotoUrlChange(null);
                onPendingFileChange(null);
                setError(null);
              }}
              className="absolute -right-1 -top-1 rounded-full border border-zinc-200 bg-white p-1 text-zinc-600 shadow-sm hover:text-red-600"
              aria-label="Remove photo"
            >
              <Trash2 className="size-3" />
            </button>
          </figure>
        ) : (
          <button
            type="button"
            disabled={converting}
            onClick={() => fileInputRef.current?.click()}
            className="flex size-24 flex-col items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 disabled:opacity-60"
          >
            <ImagePlus className="size-5" aria-hidden />
            <span className="text-[10px]">
              {converting ? "Converting..." : "Paste · drop · click"}
            </span>
          </button>
        )}
      </div>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void applyFile(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}
