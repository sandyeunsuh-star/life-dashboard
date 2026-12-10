"use client";

import imageCompression from "browser-image-compression";
import { ImagePlus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { upsertHomeLabItem } from "@/lib/supabase/queries/home-lab";
import {
  getHomeLabImagePublicUrl,
  homeLabImageObjectPath,
  uploadHomeLabImage,
} from "@/lib/supabase/storage/home-lab-images";
import type {
  HomeLabCategory,
  HomeLabFriction,
  HomeLabItem,
  HomeLabStatus,
} from "@/lib/supabase/types/home-lab";
import type { TidyCategory } from "@/lib/supabase/types/tidy-category";
import { TidyCategorySelector } from "@/app/tidy-guild/tidy-category-selector";
import {
  invokeFormSubmitHandler,
  useSaveKeyboardShortcut,
} from "@/lib/ui/use-save-keyboard-shortcut";

const CATEGORIES: HomeLabCategory[] = ["Home & Maintenance", "Organization", "Tech / Gear", "Pet Care", "Routines"];
const FRICTION: HomeLabFriction[] = ["Low", "Medium", "High"];
type PhotoSlot = "before" | "after";

export function HomeLabModal({
  open,
  item,
  onClose,
  onSaved,
  onDeleted,
  categories,
  onCategoriesChange,
}: {
  open: boolean;
  item: HomeLabItem | null;
  onClose: () => void;
  onSaved: (item: HomeLabItem, awarded: number) => void;
  onDeleted?: (item: HomeLabItem) => void;
  categories: TidyCategory[];
  onCategoriesChange: (categories: TidyCategory[]) => void;
}) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const beforeFileRef = useRef<HTMLInputElement>(null);
  const afterFileRef = useRef<HTMLInputElement>(null);
  const beforePreviewUrlRef = useRef<string | null>(null);
  const afterPreviewUrlRef = useRef<string | null>(null);
  const [title, setTitle] = useState(item?.title ?? "");
  const [category, setCategory] = useState<HomeLabCategory>(
    item?.category ?? "Home & Maintenance",
  );
  const [tidyCategoryId, setTidyCategoryId] = useState(item?.tidy_category_id ?? categories[0]?.id ?? "");
  const [friction, setFriction] = useState<HomeLabFriction>(
    item?.friction_level ?? "Medium",
  );
  const [status, setStatus] = useState<HomeLabStatus>(item?.status ?? "open");
  const [rewardPoints, setRewardPoints] = useState(item?.reward_points ?? 25);
  const [painPoints, setPainPoints] = useState(item?.pain_points ?? "");
  const [hypothesis, setHypothesis] = useState(item?.hypothesis ?? "");
  const [supplies, setSupplies] = useState(item?.supplies ?? "");
  const [solutionNotes, setSolutionNotes] = useState(
    item?.solution_notes ?? "",
  );
  const [imageUrl, setImageUrl] = useState<string | null>(
    item?.image_url ?? null,
  );
  const [afterImageUrl, setAfterImageUrl] = useState<string | null>(
    item?.after_image_url ?? null,
  );
  const [pendingBeforeFile, setPendingBeforeFile] = useState<File | null>(null);
  const [pendingAfterFile, setPendingAfterFile] = useState<File | null>(null);
  const [beforePreviewUrl, setBeforePreviewUrl] = useState<string | null>(null);
  const [afterPreviewUrl, setAfterPreviewUrl] = useState<string | null>(null);
  const [activePhotoSlot, setActivePhotoSlot] = useState<PhotoSlot | null>(
    item?.image_url ? (item?.after_image_url ? null : "after") : "before",
  );
  const [dragOverSlot, setDragOverSlot] = useState<PhotoSlot | null>(null);
  const [processingPhotos, setProcessingPhotos] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setPendingPhoto = useCallback((slot: PhotoSlot, file: File) => {
    const previewRef =
      slot === "before" ? beforePreviewUrlRef : afterPreviewUrlRef;
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    const previewUrl = URL.createObjectURL(file);
    previewRef.current = previewUrl;
    if (slot === "before") {
      setPendingBeforeFile(file);
      setBeforePreviewUrl(previewUrl);
    } else {
      setPendingAfterFile(file);
      setAfterPreviewUrl(previewUrl);
    }
  }, []);

  const clearPendingPhoto = useCallback((slot: PhotoSlot) => {
    const previewRef =
      slot === "before" ? beforePreviewUrlRef : afterPreviewUrlRef;
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    if (slot === "before") {
      setPendingBeforeFile(null);
      setBeforePreviewUrl(null);
    } else {
      setPendingAfterFile(null);
      setAfterPreviewUrl(null);
    }
  }, []);

  useEffect(
    () => () => {
      if (beforePreviewUrlRef.current) {
        URL.revokeObjectURL(beforePreviewUrlRef.current);
      }
      if (afterPreviewUrlRef.current) {
        URL.revokeObjectURL(afterPreviewUrlRef.current);
      }
    },
    [],
  );

  const applyFile = useCallback(async (file: File | undefined, slot: PhotoSlot) => {
    if (!file) return;
    if (
      !file.type.startsWith("image/") &&
      !/\.(heic|heif|jpg|jpeg|png|webp)$/i.test(file.name)
    ) {
      setError("Choose an image file for this photo slot.");
      return;
    }

    setError(null);
    setProcessingPhotos((count) => count + 1);
    try {
      let sourceFile = file;
      if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) {
        const { heicTo } = await import("heic-to");
        const jpegBlob = await heicTo({
          blob: file,
          type: "image/jpeg",
          quality: 0.9,
        });
        sourceFile = new File(
          [jpegBlob],
          file.name.replace(/\.(heic|heif)$/i, ".jpg"),
          { type: "image/jpeg" },
        );
      }

      const compressed = await imageCompression(sourceFile, {
        maxWidthOrHeight: 1200,
        maxSizeMB: 0.4,
        useWebWorker: false,
        fileType: "image/webp",
      });
      const webpFile = new File(
        [compressed],
        `home-lab-${crypto.randomUUID()}.webp`,
        { type: "image/webp" },
      );
      setPendingPhoto(slot, webpFile);
      if (slot === "before") {
        setImageUrl(null);
      } else {
        setAfterImageUrl(null);
      }
      setActivePhotoSlot(slot);
    } catch (photoError) {
      setError(`Could not prepare ${file.name}: ${formatSupabaseError(photoError)}`);
    } finally {
      setProcessingPhotos((count) => Math.max(0, count - 1));
    }
  }, [setPendingPhoto]);

  useEffect(() => {
    if (!open) return;
    function onPaste(event: ClipboardEvent) {
      const beforeOccupied = Boolean(imageUrl || pendingBeforeFile);
      const afterOccupied = Boolean(afterImageUrl || pendingAfterFile);
      const targetSlot =
        activePhotoSlot ??
        (!beforeOccupied ? "before" : !afterOccupied ? "after" : "before");
      for (const entry of event.clipboardData?.items ?? []) {
        if (entry.type.startsWith("image/")) {
          const file = entry.getAsFile();
          if (file) {
            event.preventDefault();
            void applyFile(file, targetSlot);
            return;
          }
        }
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [
    open,
    applyFile,
    activePhotoSlot,
    imageUrl,
    afterImageUrl,
    pendingBeforeFile,
    pendingAfterFile,
  ]);

  const handleSave = useCallback(async () => {
    if (!title.trim()) {
      setError("Problem / project title is required.");
      return;
    }
    setLoading(true);
    setError(null);
    const supabase = createBrowserClientInstance();
    let resolvedImageUrl = imageUrl?.trim() || null;
    let resolvedAfterImageUrl = afterImageUrl?.trim() || null;

    if (pendingBeforeFile || pendingAfterFile) {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user) {
        setError(formatSupabaseError(authError ?? "Not signed in."));
        setLoading(false);
        return;
      }
      const userId = auth.user.id;
      try {
        async function uploadPhoto(file: File) {
          const objectPath = homeLabImageObjectPath(
            userId,
            crypto.randomUUID(),
          );
          const upload = await uploadHomeLabImage(supabase, objectPath, file);
          if (upload.error) throw upload.error;
          return getHomeLabImagePublicUrl(supabase, objectPath);
        }

        if (pendingBeforeFile) {
          resolvedImageUrl = await uploadPhoto(pendingBeforeFile);
        }
        if (pendingAfterFile) {
          resolvedAfterImageUrl = await uploadPhoto(pendingAfterFile);
        }
      } catch (uploadError) {
        setError(formatSupabaseError(uploadError));
        setLoading(false);
        return;
      }
    }

    const { data, awarded, error: saveError } = await upsertHomeLabItem(supabase, {
      id: item?.id,
      title: title.trim(),
      category,
      tidy_category_id: tidyCategoryId || null,
      friction_level: friction,
      status,
      reward_points: Math.max(0, Math.floor(rewardPoints)),
      pain_points: painPoints,
      hypothesis,
      supplies,
      solution_notes: solutionNotes,
      image_url: resolvedImageUrl,
      after_image_url: resolvedAfterImageUrl,
    });
    setLoading(false);
    if (saveError || !data) {
      setError(formatSupabaseError(saveError));
      return;
    }
    onSaved(data, awarded);
    onClose();
  }, [
    title,
    category,
    tidyCategoryId,
    friction,
    status,
    rewardPoints,
    painPoints,
    hypothesis,
    supplies,
    solutionNotes,
    imageUrl,
    afterImageUrl,
    pendingBeforeFile,
    pendingAfterFile,
    item,
    onSaved,
    onClose,
  ]);

  useSaveKeyboardShortcut(
    open,
    loading || processingPhotos > 0,
    () => invokeFormSubmitHandler(handleSave),
  );

  if (!open) return null;

  const photoSlots = [
    {
      id: "before" as const,
      label: "Before (Pre)",
      helper: "The problem or initial state",
      preview: beforePreviewUrl ?? imageUrl,
      fileRef: beforeFileRef,
    },
    {
      id: "after" as const,
      label: "After (Post)",
      helper: "The finished fix or result",
      preview: afterPreviewUrl ?? afterImageUrl,
      fileRef: afterFileRef,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-zinc-950/20 p-3 backdrop-blur-sm"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4">
          <h2 className="text-base font-semibold text-zinc-900">
            {item ? "Edit Experiment" : "New Issue / Experiment"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        <form
          ref={formRef}
          id={formId}
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
          className="space-y-5 overflow-y-auto px-6 py-5"
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-zinc-700">Problem / Project Title *</span>
            <input
              className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What needs solving?"
              required
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-zinc-700">Category</span>
              <select
                className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900"
                value={category}
                onChange={(e) => setCategory(e.target.value as HomeLabCategory)}
              >
                {CATEGORIES.map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-zinc-700">Friction</span>
              <select
                className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900"
                value={friction}
                onChange={(e) => setFriction(e.target.value as HomeLabFriction)}
              >
                {FRICTION.map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-zinc-700">Stage</span>
              <select
                className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900"
                value={status}
                onChange={(e) => setStatus(e.target.value as HomeLabStatus)}
              >
                <option value="open">Open Issues</option>
                <option value="testing">Testing Fix</option>
                <option value="solved">Solved Playbook</option>
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-zinc-700">Tidy Icon Category</span>
            <TidyCategorySelector
              categories={categories}
              value={tidyCategoryId}
              onChange={setTidyCategoryId}
              onCategoriesChange={onCategoriesChange}
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-zinc-700">Tidy Guild Reward Points</span>
            <div className="flex items-center gap-2">
              {[15, 25, 50, 100].map((points) => (
                <button
                  key={points}
                  type="button"
                  onClick={() => setRewardPoints(points)}
                  className={`h-9 rounded-lg border px-3 text-xs font-semibold tabular-nums ${rewardPoints === points ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"}`}
                >
                  +{points}
                </button>
              ))}
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  value={rewardPoints}
                  onChange={(e) => setRewardPoints(Math.max(0, Number(e.target.value) || 0))}
                  className="h-9 w-24 rounded-lg border border-zinc-200 px-3 pr-8 text-right text-sm tabular-nums text-zinc-900"
                  aria-label="Custom reward points"
                />
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-400">pts</span>
              </div>
            </div>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-zinc-700">
              Pain Points / What&apos;s Bothering Me
            </span>
            <textarea
              rows={3}
              className="w-full min-h-[76px] resize-y rounded-lg border border-zinc-200 p-3 text-sm text-zinc-900 placeholder:text-zinc-400"
              placeholder="What specifically creates friction, clutter, or annoyance here?"
              value={painPoints}
              onChange={(e) => setPainPoints(e.target.value)}
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-zinc-700">
                Hypothesis / What We&apos;re Trying
              </span>
              <textarea
                rows={4}
                className="min-h-[84px] w-full resize-y rounded-lg border border-zinc-200 p-3 text-sm text-zinc-900"
                value={hypothesis}
                onChange={(e) => setHypothesis(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-zinc-700">Supplies / Parts Needed</span>
              <textarea
                rows={4}
                className="min-h-[84px] w-full resize-y rounded-lg border border-zinc-200 p-3 text-sm text-zinc-900"
                value={supplies}
                onChange={(e) => setSupplies(e.target.value)}
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-zinc-700">Winning Solution Notes</span>
            <textarea
              rows={3}
              className="min-h-[76px] w-full resize-y rounded-lg border border-zinc-200 p-3 text-sm text-zinc-900"
              value={solutionNotes}
              onChange={(e) => setSolutionNotes(e.target.value)}
            />
          </label>

          <section className="space-y-2">
            <div>
              <span className="text-xs font-medium text-zinc-700">
                Before &amp; After Photos
              </span>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
                Click or focus a slot before pasting. Otherwise, images go to
                the first empty slot.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {photoSlots.map((slot) => (
                <div
                  key={slot.id}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragOverSlot(slot.id);
                    setActivePhotoSlot(slot.id);
                  }}
                  onDragEnter={(event) => {
                    event.preventDefault();
                    setDragOverSlot(slot.id);
                    setActivePhotoSlot(slot.id);
                  }}
                  onDragLeave={() => setDragOverSlot(null)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragOverSlot(null);
                    setActivePhotoSlot(slot.id);
                    void applyFile(event.dataTransfer.files?.[0], slot.id);
                  }}
                  className={`rounded-xl border p-3 transition ${
                    dragOverSlot === slot.id
                      ? "border-zinc-500 bg-zinc-50 ring-1 ring-zinc-300"
                      : activePhotoSlot === slot.id
                        ? "border-zinc-400 bg-zinc-50/70 ring-1 ring-zinc-200"
                        : "border-zinc-200 bg-white"
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-800">
                      {slot.label}
                    </span>
                    <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-400">
                      {slot.id === "before" ? "Pre" : "Post"}
                    </span>
                  </div>
                  <p className="mb-2 text-[10px] text-zinc-500">{slot.helper}</p>
                  {slot.preview ? (
                    <div className="relative mb-2">
                      <img
                        src={slot.preview}
                        alt={`${slot.label} photo preview`}
                        loading="lazy"
                        className="h-36 w-full rounded-lg border border-zinc-200 bg-zinc-50 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setActivePhotoSlot(slot.id);
                          clearPendingPhoto(slot.id);
                          if (slot.id === "before") {
                            setImageUrl(null);
                          } else {
                            setAfterImageUrl(null);
                          }
                        }}
                        className="absolute right-2 top-2 rounded-full border border-zinc-200 bg-white/95 p-2 text-zinc-500 shadow-sm transition hover:text-red-700"
                        aria-label={`Remove ${slot.label} photo`}
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      setActivePhotoSlot(slot.id);
                      slot.fileRef.current?.click();
                    }}
                    onFocus={() => setActivePhotoSlot(slot.id)}
                    disabled={processingPhotos > 0}
                    className="flex min-h-20 w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-zinc-300 bg-zinc-50/60 px-3 py-4 text-center text-[11px] text-zinc-500 transition hover:bg-zinc-50 disabled:opacity-50"
                  >
                    <span className="inline-flex items-center gap-2 font-medium text-zinc-700">
                      <ImagePlus className="size-4" aria-hidden />
                      {slot.preview ? "Replace photo" : "Click, drop, or paste"}
                    </span>
                    <span>
                      {processingPhotos > 0
                        ? "Preparing photo…"
                        : "HEIC, JPEG, PNG, or WebP"}
                    </span>
                  </button>
                  <input
                    ref={slot.fileRef}
                    type="file"
                    accept="image/*,.heic,.heif"
                    className="hidden"
                    onChange={(event) => {
                      void applyFile(event.target.files?.[0], slot.id);
                      event.target.value = "";
                    }}
                  />
                </div>
              ))}
            </div>
          </section>

          {error ? <p className="text-sm text-red-700">{error}</p> : null}
        </form>

        <div className="flex items-center justify-end gap-2.5 border-t border-zinc-100 bg-zinc-50/70 px-6 py-3.5">
          {item && onDeleted ? (
            <button
              type="button"
              onClick={() => onDeleted(item)}
              className="mr-auto h-9 rounded-lg px-2 text-sm font-medium text-red-700 hover:bg-red-50"
            >
              Delete
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading || processingPhotos > 0}
            onClick={() => void handleSave()}
            className="h-9 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {loading
              ? "Saving…"
              : processingPhotos > 0
                ? "Preparing photos…"
                : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
