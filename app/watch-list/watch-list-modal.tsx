"use client";

import imageCompression from "browser-image-compression";
import { ImagePlus, Link2, Star, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { saveWatchListItem } from "@/lib/supabase/queries/watch-list";
import {
  getWatchListPosterPublicUrl,
  removeWatchListPoster,
  uploadWatchListPoster,
  watchListPosterObjectPath,
} from "@/lib/supabase/storage/watch-list";
import type {
  SaveWatchListItemInput,
  WatchListItem,
  WatchListMediaType,
  WatchListStatus,
} from "@/lib/supabase/types/watch-list";

type PendingPoster = { file: File; preview: string };

const labelClass = "text-xs font-medium text-zinc-700";
const inputClass =
  "h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-zinc-400";
const statusOptions: { value: WatchListStatus; label: string }[] = [
  { value: "watching", label: "Watching" },
  { value: "up_next", label: "Up Next" },
  { value: "watched", label: "Watched" },
  { value: "dropped", label: "Dropped" },
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not preview this poster."));
    };
    reader.onerror = () => reject(new Error("Could not read this poster."));
    reader.readAsDataURL(file);
  });
}

export function WatchListModal({
  item,
  onClose,
  onSaved,
}: {
  item: WatchListItem | null;
  onClose: () => void;
  onSaved: (item: WatchListItem) => void;
}) {
  const formId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const supabase = createBrowserClientInstance();
  const [title, setTitle] = useState(item?.title ?? "");
  const [mediaType, setMediaType] = useState<WatchListMediaType>(
    item?.media_type ?? "tv",
  );
  const [status, setStatus] = useState<WatchListStatus>(
    item?.status ?? "up_next",
  );
  const [platform, setPlatform] = useState(item?.platform ?? "");
  const [seasonEpisode, setSeasonEpisode] = useState(
    item?.season_episode ?? "",
  );
  const [rating, setRating] = useState<number | null>(item?.rating ?? null);
  const [posterUrl, setPosterUrl] = useState(item?.poster_url ?? "");
  const [posterPath, setPosterPath] = useState(item?.poster_path ?? null);
  const [recommendedBy, setRecommendedBy] = useState(
    item?.recommended_by ?? "",
  );
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [pendingPoster, setPendingPoster] = useState<PendingPoster | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const applyPosterFile = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setErrorMessage("Choose an image file for the poster.");
      return;
    }

    setErrorMessage("");
    try {
      const compressed = await imageCompression(file, {
        maxWidthOrHeight: 900,
        useWebWorker: true,
        fileType: "image/webp",
        initialQuality: 0.86,
      });
      const webpFile = new File(
        [compressed],
        `watch-list-poster-${crypto.randomUUID()}.webp`,
        { type: "image/webp" },
      );
      setPendingPoster({
        file: webpFile,
        preview: await readFileAsDataUrl(webpFile),
      });
      setPosterUrl("");
    } catch (error) {
      setErrorMessage(
        `Could not prepare ${file.name}: ${formatSupabaseError(error)}`,
      );
    }
  }, []);

  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const items = Array.from(event.clipboardData?.items ?? []);
      const image = items
        .filter((clipboardItem) => clipboardItem.type.startsWith("image/"))
        .map((clipboardItem) => clipboardItem.getAsFile())
        .find((file): file is File => Boolean(file));
      if (!image) return;
      event.preventDefault();
      void applyPosterFile(image);
    }

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [applyPosterFile]);

  function choosePoster(file: File | undefined) {
    if (file) void applyPosterFile(file);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) {
      setErrorMessage("Add a title to save this item.");
      return;
    }

    setSaving(true);
    setErrorMessage("");
    let uploadedPath: string | null = null;
    try {
      let nextPosterUrl = posterUrl.trim() || null;
      let nextPosterPath = posterPath;

      if (pendingPoster) {
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!authData.user) throw new Error("Sign in again to upload a poster.");

        uploadedPath = watchListPosterObjectPath(
          authData.user.id,
          crypto.randomUUID(),
        );
        const { error: uploadError } = await uploadWatchListPoster(
          supabase,
          uploadedPath,
          pendingPoster.file,
        );
        if (uploadError) throw uploadError;
        nextPosterPath = uploadedPath;
        nextPosterUrl = getWatchListPosterPublicUrl(supabase, uploadedPath);
      } else if (nextPosterUrl !== item?.poster_url) {
        nextPosterPath = null;
      }

      const input: SaveWatchListItemInput = {
        ...(item ? { id: item.id } : {}),
        title,
        media_type: mediaType,
        status,
        platform,
        season_episode: mediaType === "tv" ? seasonEpisode : "",
        rating,
        poster_url: nextPosterUrl,
        poster_path: nextPosterPath,
        recommended_by: recommendedBy,
        notes,
      };
      const result = await saveWatchListItem(supabase, input);
      if (result.error || !result.data) {
        throw new Error(formatSupabaseError(result.error));
      }

      if (item?.poster_path && item.poster_path !== nextPosterPath) {
        const { error: removeError } = await removeWatchListPoster(
          supabase,
          item.poster_path,
        );
        if (removeError) {
          console.error("[supabase] removeWatchListPoster:", removeError.message);
        }
      }

      onSaved(result.data);
    } catch (error) {
      if (uploadedPath) {
        const { error: cleanupError } = await removeWatchListPoster(
          supabase,
          uploadedPath,
        );
        if (cleanupError) {
          console.error(
            "[supabase] cleanupWatchListPoster:",
            cleanupError.message,
          );
        }
      }
      setErrorMessage(formatSupabaseError(error));
    } finally {
      setSaving(false);
    }
  }

  const posterPreview = pendingPoster?.preview || posterUrl;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-zinc-900/35 p-0 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="watch-list-modal-title"
        className="max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-200 bg-white px-5 py-4">
          <div>
            <h2
              id="watch-list-modal-title"
              className="text-lg font-semibold text-zinc-900"
            >
              {item ? "Edit title" : "Add a title"}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Keep your screen queue in one place.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
            aria-label="Close dialog"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form id={formId} onSubmit={handleSubmit} className="space-y-5 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={`${labelClass} sm:col-span-2`}>
              Title
              <input
                autoFocus
                required
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className={`${inputClass} mt-1.5`}
                placeholder="What are you watching?"
              />
            </label>

            <label className={labelClass}>
              Type
              <select
                value={mediaType}
                onChange={(event) =>
                  setMediaType(event.target.value as WatchListMediaType)
                }
                className={`${inputClass} mt-1.5`}
              >
                <option value="tv">TV Show</option>
                <option value="movie">Movie</option>
              </select>
            </label>
            <label className={labelClass}>
              Status
              <select
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as WatchListStatus)
                }
                className={`${inputClass} mt-1.5`}
              >
                {statusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className={labelClass}>
              Platform
              <input
                value={platform}
                onChange={(event) => setPlatform(event.target.value)}
                className={`${inputClass} mt-1.5`}
                placeholder="Netflix, Theater…"
                list="watch-list-platform-options"
              />
              <datalist id="watch-list-platform-options">
                {[
                  "Netflix",
                  "Disney+",
                  "Apple TV+",
                  "Coupang Play",
                  "Tving",
                  "Viki",
                  "Theater",
                ].map((platformOption) => (
                  <option key={platformOption} value={platformOption} />
                ))}
              </datalist>
            </label>
            {mediaType === "tv" ? (
              <label className={labelClass}>
                Season / Episode
                <input
                  value={seasonEpisode}
                  onChange={(event) => setSeasonEpisode(event.target.value)}
                  className={`${inputClass} mt-1.5`}
                  placeholder="S2 · E4"
                />
              </label>
            ) : null}

            <div className={labelClass}>
              Rating
              <div className="mt-2 flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() =>
                      setRating((current) => (current === value ? null : value))
                    }
                    className="rounded p-1 text-amber-500 transition hover:bg-amber-50"
                    aria-label={`${value} star${value === 1 ? "" : "s"}`}
                    aria-pressed={rating === value}
                  >
                    <Star
                      className={`size-5 ${rating != null && value <= rating ? "fill-amber-400" : ""}`}
                      aria-hidden="true"
                    />
                  </button>
                ))}
                {rating ? (
                  <span className="ml-1 text-xs font-normal text-zinc-500">
                    {rating}/5
                  </span>
                ) : (
                  <span className="ml-1 text-xs font-normal text-zinc-400">
                    Optional
                  </span>
                )}
              </div>
            </div>
            <label className={labelClass}>
              Recommended by
              <input
                value={recommendedBy}
                onChange={(event) => setRecommendedBy(event.target.value)}
                className={`${inputClass} mt-1.5`}
                placeholder="A friend, a review…"
              />
            </label>

            <div className="sm:col-span-2">
              <span className={labelClass}>Poster</span>
              <div className="mt-1.5 grid gap-3 sm:grid-cols-[100px_1fr]">
                <div className="flex aspect-[2/3] items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50">
                  {posterPreview ? (
                    // Poster URLs may come from user-provided external links.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={posterPreview}
                      alt="Poster preview"
                      className="size-full object-cover"
                    />
                  ) : (
                    <ImagePlus
                      className="size-6 text-zinc-400"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
                  >
                    <ImagePlus className="size-4" aria-hidden="true" />
                    Upload image
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(event) => {
                      choosePoster(event.target.files?.[0]);
                      event.currentTarget.value = "";
                    }}
                  />
                  <p className="text-xs text-zinc-500">
                    Or paste an image with Cmd/Ctrl + V.
                  </p>
                  <label className="relative block">
                    <Link2
                      className="pointer-events-none absolute left-3 top-3 size-4 text-zinc-400"
                      aria-hidden="true"
                    />
                    <input
                      type="url"
                      value={pendingPoster ? "" : posterUrl}
                      onChange={(event) => {
                        setPosterUrl(event.target.value);
                        setPosterPath(null);
                        setPendingPoster(null);
                      }}
                      className={`${inputClass} pl-9`}
                      placeholder="Or paste a poster URL"
                      aria-label="Poster URL"
                    />
                  </label>
                  {(posterUrl || pendingPoster || posterPath) ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPendingPoster(null);
                        setPosterUrl("");
                        setPosterPath(null);
                      }}
                      className="text-xs font-medium text-zinc-500 underline decoration-zinc-300 underline-offset-2 hover:text-zinc-900"
                    >
                      Remove poster
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            <label className={`${labelClass} sm:col-span-2`}>
              Notes
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                className="mt-1.5 min-h-24 w-full resize-y rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-zinc-400"
                placeholder="Thoughts, who to watch with, where you left off…"
              />
            </label>
          </div>

          {errorMessage ? (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {errorMessage}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-zinc-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg border border-zinc-200 px-4 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form={formId}
              disabled={saving}
              className="h-10 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:cursor-wait disabled:opacity-60"
            >
              {saving ? "Saving…" : item ? "Save changes" : "Add title"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
