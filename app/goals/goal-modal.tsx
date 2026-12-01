"use client";

import imageCompression from "browser-image-compression";
import { ImagePlus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { saveAnnualGoal } from "@/lib/supabase/queries/goals";
import {
  getGoalImagePublicUrl,
  goalImageObjectPath,
  uploadGoalImage,
} from "@/lib/supabase/storage/goal-images";
import {
  GOAL_CATEGORIES,
  type AnnualGoal,
  type GoalCategory,
} from "@/lib/supabase/types/goals";
import { todayLocalDateIso } from "@/lib/tidy/backdate-dates";
import {
  invokeFormSubmitHandler,
  useSaveKeyboardShortcut,
} from "@/lib/ui/use-save-keyboard-shortcut";

type PendingPhoto = {
  file: File;
  preview: string;
  caption: string;
};

const labelClass = "text-xs font-medium text-zinc-700";
const inputClass =
  "h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-zinc-400";
const rewardPresets = [25, 50, 100, 200];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not preview this photo."));
    };
    reader.onerror = () => reject(new Error("Could not read this photo."));
    reader.readAsDataURL(file);
  });
}

export function GoalModal({
  year,
  goal,
  onClose,
  onSaved,
}: {
  year: number;
  goal: AnnualGoal;
  onClose: () => void;
  onSaved: (goal: AnnualGoal, pointsChanged: boolean) => void;
}) {
  const formId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const supabase = createBrowserClientInstance();
  const [goalNumber, setGoalNumber] = useState(String(goal.goal_number));
  const [title, setTitle] = useState(goal.title);
  const [category, setCategory] = useState<GoalCategory>(goal.category);
  const [isCompleted, setIsCompleted] = useState(goal.is_completed);
  const [completedAt, setCompletedAt] = useState(
    goal.completed_at ?? (goal.is_completed ? todayLocalDateIso() : ""),
  );
  const [rewardPoints, setRewardPoints] = useState(String(goal.reward_points));
  const [memoryNotes, setMemoryNotes] = useState(goal.memory_notes ?? "");
  const [photoUrls, setPhotoUrls] = useState(goal.photo_urls);
  const [photoCaptions, setPhotoCaptions] = useState(goal.photo_captions);
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const applyFiles = useCallback(
    async (files: FileList | File[]) => {
      const available = 4 - photoUrls.length - pendingPhotos.length;
      if (available <= 0) {
        setErrorMessage("This goal can hold up to 4 photos.");
        return;
      }

      const candidates = Array.from(files)
        .filter(
          (file) =>
            file.type.startsWith("image/") ||
            /\.(heic|heif|jpg|jpeg|png|webp|gif)$/i.test(file.name),
        )
        .slice(0, available);
      if (candidates.length === 0) {
        setErrorMessage("Choose an image file to add a memory photo.");
        return;
      }

      setErrorMessage("");
      const processed: PendingPhoto[] = [];
      for (const file of candidates) {
        let sourceFile = file;
        const isHeic =
          /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
        try {
          if (isHeic) {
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
            maxWidthOrHeight: 1600,
            maxSizeMB: 0.6,
            useWebWorker: false,
            fileType: "image/webp",
          });
          const webpFile = new File(
            [compressed],
            `goal-photo-${crypto.randomUUID()}.webp`,
            { type: "image/webp" },
          );
          processed.push({
            file: webpFile,
            preview: await readFileAsDataUrl(webpFile),
            caption: "",
          });
        } catch (error) {
          setErrorMessage(
            `Could not prepare ${file.name}: ${formatSupabaseError(error)}`,
          );
        }
      }

      if (processed.length) {
        setPendingPhotos((current) => [...current, ...processed]);
      }
    },
    [photoUrls.length, pendingPhotos.length],
  );

  const handleSave = useCallback(async () => {
    const parsedGoalNumber = Number(goalNumber);
    const parsedReward = Number(rewardPoints);
    if (!title.trim()) {
      setErrorMessage("Goal title is required.");
      return;
    }
    if (!Number.isInteger(parsedGoalNumber) || parsedGoalNumber < 1) {
      setErrorMessage("Goal number must be 1 or higher.");
      return;
    }
    if (!Number.isInteger(parsedReward) || parsedReward < 0) {
      setErrorMessage("Reward points must be a whole number of 0 or more.");
      return;
    }
    if (isCompleted && !completedAt) {
      setErrorMessage("Add a completed date for an achieved goal.");
      return;
    }

    setLoading(true);
    setErrorMessage("");
    const auth = await supabase.auth.getUser();
    if (auth.error || !auth.data.user) {
      setLoading(false);
      setErrorMessage(formatSupabaseError(auth.error ?? "Not signed in."));
      return;
    }

    const uploadedUrls: string[] = [];
    for (const photo of pendingPhotos) {
      const objectPath = goalImageObjectPath(
        auth.data.user.id,
        crypto.randomUUID(),
      );
      const upload = await uploadGoalImage(supabase, objectPath, photo.file);
      if (upload.error) {
        setLoading(false);
        setErrorMessage(formatSupabaseError(upload.error));
        return;
      }
      uploadedUrls.push(getGoalImagePublicUrl(supabase, objectPath));
    }

    const allUrls = [...photoUrls, ...uploadedUrls].slice(0, 4);
    const allCaptions = [
      ...photoCaptions,
      ...pendingPhotos.map((photo) => photo.caption),
    ].slice(0, allUrls.length);
    while (allCaptions.length < allUrls.length) allCaptions.push("");

    const result = await saveAnnualGoal(supabase, {
      id: goal.id,
      year,
      goal_number: parsedGoalNumber,
      title,
      category,
      is_completed: isCompleted,
      completed_at: isCompleted ? completedAt : null,
      reward_points: parsedReward,
      memory_notes: memoryNotes,
      photo_urls: allUrls,
      photo_captions: allCaptions,
    });
    setLoading(false);
    if (result.error || !result.data) {
      setErrorMessage(formatSupabaseError(result.error));
      return;
    }

    onSaved(result.data.goal, result.data.pointsChanged);
  }, [
    goal.id,
    year,
    goalNumber,
    title,
    rewardPoints,
    isCompleted,
    completedAt,
    supabase,
    pendingPhotos,
    photoUrls,
    photoCaptions,
    category,
    memoryNotes,
    onSaved,
  ]);

  useSaveKeyboardShortcut(true, loading, () =>
    invokeFormSubmitHandler(handleSave),
  );

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-zinc-950/25 p-3 backdrop-blur-sm"
      onMouseDown={(event) =>
        event.target === event.currentTarget && onClose()
      }
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4 sm:px-6">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-stone-500">
              {year} · Goal {String(goal.goal_number).padStart(2, "0")}
            </p>
            <h2 className="mt-1 font-serif text-xl font-medium text-zinc-900">
              Goal &amp; Memory
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
            aria-label="Close goal editor"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <form
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();
            void handleSave();
          }}
          className="space-y-5 overflow-y-auto px-5 py-5 sm:px-6"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[120px_1fr]">
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>Goal Number</span>
              <input
                type="number"
                min={1}
                step={1}
                value={goalNumber}
                onChange={(event) => setGoalNumber(event.target.value)}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>Goal Title *</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className={inputClass}
                placeholder="A small adventure, a brave change..."
                required
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>Category</span>
              <select
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as GoalCategory)
                }
                className={inputClass}
              >
                {GOAL_CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-col gap-1.5">
              <span className={labelClass}>Status</span>
              <div className="flex rounded-lg border border-zinc-200 bg-[#F7F5F2] p-1">
                {[
                  { value: false, label: "In Progress" },
                  { value: true, label: "Achieved" },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      setIsCompleted(item.value);
                      if (item.value && !completedAt) {
                        setCompletedAt(todayLocalDateIso());
                      }
                      if (!item.value) setCompletedAt("");
                    }}
                    aria-pressed={isCompleted === item.value}
                    className={`flex-1 rounded-md px-2 py-2 text-xs font-medium transition ${
                      isCompleted === item.value
                        ? "bg-white text-zinc-900 shadow-sm"
                        : "text-stone-500 hover:text-stone-800"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {isCompleted ? (
            <label className="flex max-w-xs flex-col gap-1.5">
              <span className={labelClass}>Completed Date</span>
              <input
                type="date"
                value={completedAt}
                onChange={(event) => setCompletedAt(event.target.value)}
                className={inputClass}
              />
            </label>
          ) : null}

          <div className="space-y-2">
            <span className={labelClass}>Tidy Guild Reward Points</span>
            <div className="flex flex-wrap gap-2">
              {rewardPresets.map((points) => (
                <button
                  key={points}
                  type="button"
                  onClick={() => setRewardPoints(String(points))}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    rewardPoints === String(points)
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                  }`}
                >
                  +{points}
                </button>
              ))}
            </div>
            <label className="flex max-w-xs flex-col gap-1.5">
              <span className="sr-only">Reward points</span>
              <input
                type="text"
                inputMode="numeric"
                value={rewardPoints}
                onChange={(event) => setRewardPoints(event.target.value)}
                className={inputClass}
                aria-label="Reward points"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className={labelClass}>Memory Keeping — Story &amp; Details</span>
            <textarea
              rows={5}
              value={memoryNotes}
              onChange={(event) => setMemoryNotes(event.target.value)}
              className="w-full resize-y rounded-lg border border-zinc-200 p-3 text-sm leading-relaxed text-zinc-900 outline-none focus:border-zinc-400"
              placeholder="How it happened, the little milestones, or what you learned along the way..."
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className={labelClass}>Polaroid Photo Strip · up to 4</span>
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(event) => {
                event.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragOver(false);
                if (event.dataTransfer.files.length) {
                  void applyFiles(event.dataTransfer.files);
                }
              }}
              className={`cursor-pointer rounded-xl border border-dashed px-4 py-5 text-center text-xs transition ${
                dragOver
                  ? "border-stone-400 bg-stone-100/70 text-stone-700"
                  : "border-stone-300 bg-[#FCFBF9] text-stone-500 hover:bg-stone-50"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <ImagePlus className="size-4" aria-hidden />
                Drop, paste, or click to add photos
              </span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.heic,.heif"
              multiple
              className="sr-only"
              onChange={(event) => {
                if (event.target.files) void applyFiles(event.target.files);
                event.target.value = "";
              }}
            />

            <div className="mt-2 flex flex-wrap gap-3">
              {photoUrls.map((url, index) => (
                <figure
                  key={`saved-${url}-${index}`}
                  className="w-32 border border-stone-200 bg-white p-2 pb-3 shadow-sm"
                >
                  <img
                    src={url}
                    alt={photoCaptions[index] || title}
                    loading="lazy"
                    className="aspect-[4/5] w-full bg-stone-100 object-cover"
                  />
                  <input
                    value={photoCaptions[index] ?? ""}
                    onChange={(event) =>
                      setPhotoCaptions((current) =>
                        current.map((caption, i) =>
                          i === index ? event.target.value : caption,
                        ),
                      )
                    }
                    placeholder="Caption"
                    className="mt-2 h-8 w-full border-b border-stone-200 text-xs text-zinc-700 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoUrls((current) =>
                        current.filter((_, i) => i !== index),
                      );
                      setPhotoCaptions((current) =>
                        current.filter((_, i) => i !== index),
                      );
                    }}
                    className="mt-2 text-red-600 hover:text-red-700"
                    aria-label="Remove photo"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                </figure>
              ))}
              {pendingPhotos.map((photo, index) => (
                <figure
                  key={photo.preview}
                  className="w-32 border border-stone-200 bg-white p-2 pb-3 shadow-sm"
                >
                  <img
                    src={photo.preview}
                    alt={photo.caption || title}
                    loading="lazy"
                    className="aspect-[4/5] w-full bg-stone-100 object-cover"
                  />
                  <input
                    value={photo.caption}
                    onChange={(event) =>
                      setPendingPhotos((current) =>
                        current.map((item, i) =>
                          i === index
                            ? { ...item, caption: event.target.value }
                            : item,
                        ),
                      )
                    }
                    placeholder="Caption"
                    className="mt-2 h-8 w-full border-b border-stone-200 text-xs text-zinc-700 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPendingPhotos((current) =>
                        current.filter((_, i) => i !== index),
                      )
                    }
                    className="mt-2 text-red-600 hover:text-red-700"
                    aria-label="Remove pending photo"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                </figure>
              ))}
            </div>
          </div>

          {errorMessage ? (
            <p role="alert" className="text-sm text-red-700">
              {errorMessage}
            </p>
          ) : null}
        </form>

        <div className="flex items-center justify-end gap-2.5 border-t border-zinc-100 bg-zinc-50/70 px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={loading}
            className="h-9 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white disabled:opacity-50"
          >
            {loading ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
      <PasteListener onFiles={applyFiles} />
    </div>
  );
}

function PasteListener({
  onFiles,
}: {
  onFiles: (files: FileList | File[]) => Promise<void>;
}) {
  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const items = event.clipboardData?.items;
      if (!items) return;
      const images: File[] = [];
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) images.push(file);
        }
      }
      if (images.length) {
        event.preventDefault();
        void onFiles(images);
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [onFiles]);
  return null;
}
