"use client";

import imageCompression from "browser-image-compression";
import { ImagePlus, Star, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { deleteLifeMemory, upsertLifeMemory } from "@/lib/supabase/queries/memories";
import { uploadLifeMemoryImageFromFile } from "@/lib/supabase/storage/memory-images";
import type { LifeMemoryRow, LifeMemoryTagRow } from "@/lib/supabase/types/memories";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import { useSaveKeyboardShortcut } from "@/lib/ui/use-save-keyboard-shortcut";
import { SaveShortcutHint } from "@/lib/ui/save-shortcut-hint";

type MemoryModalProps = {
  open: boolean;
  memory: LifeMemoryRow | null;
  tags: LifeMemoryTagRow[];
  onClose: () => void;
  onSaved: (memory: LifeMemoryRow) => void;
  onDeleted?: (id: string) => void;
};

export function MemoryModal({
  open,
  memory,
  tags,
  onClose,
  onSaved,
  onDeleted,
}: MemoryModalProps) {
  const supabase = createBrowserClientInstance();
  const fileRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState("");
  const [eraLabel, setEraLabel] = useState("");
  const [memoryDate, setMemoryDate] = useState("");
  const [story, setStory] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isFavorite, setIsFavorite] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle(memory?.title ?? "");
    setEraLabel(memory?.era_label ?? "");
    setMemoryDate(memory?.memory_date ?? "");
    setStory(memory?.story ?? "");
    setPhotoUrl(memory?.photo_url ?? "");
    setPhotoFile(null);
    setPreviewUrl(null);
    setIsFavorite(memory?.is_favorite ?? false);
    setSelectedTags(memory?.tags ?? []);
    setError(null);
  }, [open, memory]);

  const performSave = async () => {
    if (saving) return;
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      let resolvedPhoto = photoUrl.trim() || null;
      if (photoFile) {
        const auth = await requireAuthUser(supabase);
        if (auth.error || !auth.user) {
          setError(formatSupabaseError(auth.error));
          return;
        }
        const compressed = await imageCompression(photoFile, {
          maxSizeMB: 0.85,
          maxWidthOrHeight: 1600,
          useWebWorker: true,
          fileType: "image/webp",
        });
        const uploaded = await uploadLifeMemoryImageFromFile(
          supabase,
          auth.user.id,
          compressed,
        );
        if (uploaded.error || !uploaded.publicUrl) {
          setError(formatSupabaseError(uploaded.error));
          return;
        }
        resolvedPhoto = uploaded.publicUrl;
      }

      const result = await upsertLifeMemory(supabase, {
        id: memory?.id,
        title,
        era_label: eraLabel,
        memory_date: memoryDate || null,
        story,
        photo_url: resolvedPhoto,
        is_favorite: isFavorite,
        tags: selectedTags,
      });

      if (result.error || !result.data) {
        setError(formatSupabaseError(result.error));
        return;
      }
      onSaved(result.data);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  useSaveKeyboardShortcut(open, saving, () => {
    void performSave();
  });

  async function handleDelete() {
    if (!memory?.id || saving) return;
    if (!window.confirm("Delete this memory?")) return;
    setSaving(true);
    const { error: deleteError } = await deleteLifeMemory(supabase, memory.id);
    setSaving(false);
    if (deleteError) {
      setError(formatSupabaseError(deleteError));
      return;
    }
    onDeleted?.(memory.id);
    onClose();
  }

  function toggleTag(name: string) {
    setSelectedTags((current) =>
      current.includes(name)
        ? current.filter((tag) => tag !== name)
        : [...current, name],
    );
  }

  if (!open) return null;

  const imagePreview = previewUrl ?? (photoUrl || null);

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <button
        type="button"
        className="absolute inset-0 bg-stone-900/25"
        aria-label="Close"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal
        aria-labelledby="memory-modal-title"
        className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-stone-200 bg-[#FFFCF8] shadow-2xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <h2 id="memory-modal-title" className="font-serif text-xl text-stone-900">
            {memory ? "Edit memory" : "New memory"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-stone-500 hover:bg-stone-100"
            aria-label="Close memory editor"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <label className="block">
            <span className="text-xs font-medium text-stone-600">Title</span>
            <input
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder='e.g. "My First Woodworking Project"'
              className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-stone-600">Era / Year</span>
              <input
                type="text"
                value={eraLabel}
                onChange={(event) => setEraLabel(event.target.value)}
                placeholder='e.g. "2015 · College Workshop"'
                className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-stone-600">Date (optional)</span>
              <input
                type="date"
                value={memoryDate}
                onChange={(event) => setMemoryDate(event.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-stone-600">Story</span>
            <textarea
              value={story}
              onChange={(event) => setStory(event.target.value)}
              rows={8}
              placeholder="Write the memory in your own words…"
              className="mt-1 w-full resize-y rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm leading-relaxed"
            />
          </label>

          <div className="space-y-2">
            <span className="text-xs font-medium text-stone-600">Photo</span>
            {imagePreview ? (
              <div className="relative overflow-hidden rounded-xl border border-stone-200">
                <img src={imagePreview} alt="" className="max-h-48 w-full object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    setPhotoUrl("");
                    setPhotoFile(null);
                    setPreviewUrl(null);
                  }}
                  className="absolute right-2 top-2 rounded-lg bg-white/90 px-2 py-1 text-xs font-medium text-stone-700 shadow"
                >
                  Remove
                </button>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  setPhotoFile(file);
                  setPreviewUrl(URL.createObjectURL(file));
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-700 hover:bg-stone-50"
              >
                <ImagePlus className="size-4" /> Upload
              </button>
              <input
                type="url"
                value={photoUrl}
                onChange={(event) => setPhotoUrl(event.target.value)}
                placeholder="Or paste photo URL"
                className="min-w-[12rem] flex-1 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsFavorite((current) => !current)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm ${
                isFavorite
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-stone-200 bg-white text-stone-700"
              }`}
            >
              <Star
                className={`size-4 ${isFavorite ? "fill-amber-400 text-amber-500" : ""}`}
              />
              Favorite
            </button>
          </div>

          {tags.length > 0 ? (
            <div>
              <span className="text-xs font-medium text-stone-600">Tags</span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {tags.map((tag) => {
                  const active = selectedTags.includes(tag.name);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => toggleTag(tag.name)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                        active
                          ? "border-stone-800 bg-stone-900 text-white"
                          : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                      }`}
                    >
                      {tag.name}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {error ? <p className="text-sm text-rose-700">{error}</p> : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 px-5 py-4">
          <div>
            {memory ? (
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm text-rose-700 hover:bg-rose-50"
              >
                <Trash2 className="size-4" /> Delete
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <SaveShortcutHint />
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-2 text-sm text-stone-600 hover:bg-stone-100"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void performSave()}
              className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save memory"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}