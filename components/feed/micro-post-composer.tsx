"use client";

import { ImagePlus, Loader2, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

import { usePostKeyboardShortcut } from "@/lib/feed/use-post-shortcut";
import { useMicroPostSubmit } from "@/lib/feed/use-micro-post-submit";
import type { LifeMicroPostRow } from "@/lib/supabase/types/feed";

type MicroPostComposerProps = {
  supabase: SupabaseClient;
  variant?: "full" | "compact";
  parentId?: string | null;
  placeholder?: string;
  onPosted: (post: LifeMicroPostRow) => void;
  onError?: (message: string) => void;
  className?: string;
};

export function MicroPostComposer({
  supabase,
  variant = "full",
  parentId = null,
  placeholder = "What's on your mind?",
  onPosted,
  onError,
  className = "",
}: MicroPostComposerProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [body, setBody] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const { submitPost, posting } = useMicroPostSubmit(supabase);

  const canPost = Boolean(body.trim() || photoFile);

  const clearComposer = useCallback(() => {
    setBody("");
    setPhotoFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    if (fileRef.current) fileRef.current.value = "";
  }, [previewUrl]);

  const handlePost = useCallback(async () => {
    if (!canPost || posting) return;
    const result = await submitPost({ body, parentId, photoFile });
    if (result.error) {
      onError?.(result.error);
      return;
    }
    if (result.data) {
      onPosted(result.data);
      clearComposer();
    }
  }, [
    body,
    canPost,
    clearComposer,
    onError,
    onPosted,
    parentId,
    photoFile,
    posting,
    submitPost,
  ]);

  usePostKeyboardShortcut(true, posting || !canPost, () => {
    void handlePost();
  });

  function onPickPhoto(file: File | null) {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (!file) {
      setPhotoFile(null);
      setPreviewUrl(null);
      return;
    }
    setPhotoFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  const isCompact = variant === "compact";

  const shellClass = isCompact
    ? `rounded-xl border border-stone-200 bg-white p-3 ${className}`
    : `rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5 ${className}`;

  return (
    <div className={shellClass}>
      <div className="flex items-start gap-2">
        <label className="sr-only" htmlFor={`feed-composer-${variant}`}>
          {placeholder}
        </label>
        {isCompact ? (
          <input
            id={`feed-composer-${variant}`}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder={placeholder}
            className="h-9 min-w-0 flex-1 rounded-lg border border-stone-200 px-2.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-stone-400 focus:outline-none"
          />
        ) : (
          <textarea
            id={`feed-composer-${variant}`}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder={placeholder}
            rows={3}
            className="min-h-[4.5rem] min-w-0 flex-1 resize-y rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm leading-relaxed text-stone-900 placeholder:text-stone-400 focus:border-stone-400 focus:outline-none"
          />
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null;
            onPickPhoto(file);
          }}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className={`shrink-0 rounded-lg border border-stone-200 text-stone-500 transition hover:border-stone-300 hover:text-stone-700 ${
            isCompact ? "p-2" : "p-2.5"
          }`}
          aria-label="Add photo"
        >
          <ImagePlus className={isCompact ? "size-3.5" : "size-4"} />
        </button>
        <button
          type="button"
          disabled={!canPost || posting}
          onClick={() => void handlePost()}
          className={`shrink-0 rounded-lg bg-stone-900 font-medium text-white hover:bg-stone-800 disabled:opacity-40 ${
            isCompact ? "h-9 px-2.5 text-xs" : "rounded-xl px-5 py-2.5 text-sm"
          }`}
        >
          {posting ? (
            <Loader2 className={`animate-spin ${isCompact ? "size-3.5" : "size-4"}`} />
          ) : (
            "Post"
          )}
        </button>
      </div>
      {previewUrl ? (
        <div className="relative mt-3 inline-block max-w-full">
          <button
            type="button"
            onClick={() => onPickPhoto(null)}
            className="absolute top-2 right-2 rounded-full bg-stone-900/70 p-1 text-white hover:bg-stone-900"
            aria-label="Remove photo"
          >
            <X className="size-3.5" />
          </button>
          <img
            src={previewUrl}
            alt="Selected"
            className="max-h-48 rounded-xl border border-stone-200 object-cover"
          />
        </div>
      ) : null}
      {!isCompact ? (
        <p className="mt-2 font-mono text-[10px] tracking-wide text-stone-400">
          ⌘ / Ctrl + Enter to post
        </p>
      ) : null}
    </div>
  );
}