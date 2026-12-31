"use client";

import imageCompression from "browser-image-compression";
import {
  ChevronDown,
  ChevronUp,
  Check,
  ImagePlus,
  Sparkles,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { DecemberMagicClosingReflections } from "@/app/december-magic/december-magic-closing-reflections";
import { ChristmasMoviesSidebar } from "@/app/december-magic/christmas-movies-sidebar";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  addDecemberMagicTradition,
  createDecemberMagicMovie,
  deleteDecemberMagicTradition,
  deleteDecemberMagicMovie,
  fetchDecemberMagicSnapshot,
  listDecemberMagicMovies,
  setDecemberMagicTraditionDone,
  toggleDecemberMagicMovieWatched,
  updateDecemberMagicMovie,
  updateDecemberMagicTradition,
  upsertDecemberMagicEntry,
} from "@/lib/supabase/queries/december-magic";
import {
  uploadDecemberMagicImageFromFile,
  uploadDecemberMagicMoviePosterFromFile,
} from "@/lib/supabase/storage/december-magic-images";
import type {
  DecemberMagicEntryRow,
  DecemberMagicMovieRow,
  DecemberMagicPhoto,
  DecemberMagicReflectionRow,
  DecemberMagicTraditionRow,
} from "@/lib/supabase/types/december-magic";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import { useSaveKeyboardShortcut } from "@/lib/ui/use-save-keyboard-shortcut";

type PhotoDraft = {
  key: string;
  url: string | null;
  file: File | null;
  previewUrl: string | null;
  caption: string;
};

const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);
const MAX_PHOTOS = 4;

function dayStamp(year: number, day: number) {
  const date = new Date(year, 11, day);
  const formatted = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
  return `DAY ${String(day).padStart(2, "0")} · ${formatted}`.toUpperCase();
}

function rowHasMemory(entry: DecemberMagicEntryRow) {
  return Boolean(
    entry.story_headline?.trim() ||
      entry.story_text?.trim() ||
      entry.photos.length,
  );
}

function photoDraftsFromEntry(entry: DecemberMagicEntryRow | undefined): PhotoDraft[] {
  return (entry?.photos ?? []).slice(0, MAX_PHOTOS).map((photo, index) => ({
    key: `${entry?.id ?? "photo"}-${index}`,
    url: photo.url,
    file: null,
    previewUrl: null,
    caption: photo.caption,
  }));
}

function PhotoFrame({
  src,
  caption,
  captionInput,
  onCaptionChange,
  onRemove,
  disabled = false,
}: {
  src: string;
  caption: string;
  captionInput?: boolean;
  onCaptionChange?: (caption: string) => void;
  onRemove?: () => void;
  disabled?: boolean;
}) {
  return (
    <figure className="relative w-[9.5rem] shrink-0 border border-stone-200 bg-white p-2 pb-3 shadow-sm">
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-stone-100">
        <Image
          src={src}
          alt=""
          fill
          unoptimized
          sizes="152px"
          className="object-cover"
        />
      </div>
      {captionInput ? (
        <input
          value={caption}
          disabled={disabled}
          onChange={(event) => onCaptionChange?.(event.target.value)}
          placeholder="Add a small caption…"
          aria-label="Photo caption"
          className="mt-2 w-full border-0 bg-transparent px-0 py-1 text-xs text-stone-700 outline-none placeholder:text-stone-400 focus:ring-0"
        />
      ) : caption ? (
        <figcaption className="mt-2 line-clamp-2 min-h-4 text-xs leading-relaxed text-stone-600">
          {caption}
        </figcaption>
      ) : null}
      {onRemove ? (
        <button
          type="button"
          disabled={disabled}
          onClick={onRemove}
          className="absolute -right-2 -top-2 rounded-full border border-stone-200 bg-white p-1.5 text-stone-500 shadow-sm hover:text-red-700"
          aria-label="Remove photo"
        >
          <Trash2 className="size-3" />
        </button>
      ) : null}
    </figure>
  );
}

export function DecemberMagicDashboard({
  year: initialYear,
  initialSelectedDay,
  initialTraditions,
  initialEntries,
  initialMovies,
  initialReflection,
}: {
  year: number;
  initialSelectedDay: number;
  initialTraditions: DecemberMagicTraditionRow[];
  initialEntries: DecemberMagicEntryRow[];
  initialMovies: DecemberMagicMovieRow[];
  initialReflection: DecemberMagicReflectionRow | null;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlsRef = useRef<string[]>([]);
  const [year, setYear] = useState(initialYear);
  const [reflection, setReflection] = useState(initialReflection);
  const [switchingYear, setSwitchingYear] = useState(false);
  const yearOptions = [initialYear, initialYear + 1];
  const [traditions, setTraditions] = useState(initialTraditions);
  const [entries, setEntries] = useState(initialEntries);
  const [movies, setMovies] = useState(initialMovies);
  const [selectedDay, setSelectedDay] = useState(initialSelectedDay);
  const initialEntry = initialEntries.find(
    (entry) => entry.day_number === initialSelectedDay,
  );
  const [draft, setDraft] = useState(() => ({
    headline: initialEntry?.story_headline ?? "",
    story: initialEntry?.story_text ?? "",
    photos: photoDraftsFromEntry(initialEntry),
  }));
  const [traditionDraft, setTraditionDraft] = useState("");
  const [traditionDetailsDraft, setTraditionDetailsDraft] = useState("");
  const [newTraditionDetailsOpen, setNewTraditionDetailsOpen] = useState(false);
  const [editingTradition, setEditingTradition] = useState<{
    id: string;
    title: string;
    details: string;
  } | null>(null);
  const [traditionsCollapsed, setTraditionsCollapsed] = useState(false);
  const [traditionsNotesCollapsed, setTraditionsNotesCollapsed] =
    useState(false);
  const [savingTraditionId, setSavingTraditionId] = useState<string | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [processingPhotos, setProcessingPhotos] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    error: boolean;
  } | null>(null);
  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const showFeedback = useCallback((message: string, error = false) => {
    setFeedback({ message, error });
  }, []);

  async function switchYear(nextYear: number) {
    if (nextYear === year || switchingYear) return;
    setSwitchingYear(true);
    const supabase = createBrowserClientInstance();
    const [snapResult, moviesResult] = await Promise.all([
      fetchDecemberMagicSnapshot(supabase, nextYear),
      listDecemberMagicMovies(supabase, nextYear),
    ]);
    setSwitchingYear(false);
    if (snapResult.error || moviesResult.error) {
      showFeedback(
        formatSupabaseError(snapResult.error ?? moviesResult.error ?? "Could not load year."),
        true,
      );
      return;
    }
    setYear(nextYear);
    setTraditions(snapResult.data?.traditions ?? []);
    setEntries(snapResult.data?.entries ?? []);
    setReflection(snapResult.data?.reflection ?? null);
    setMovies(moviesResult.data ?? []);
    const firstEntry = snapResult.data?.entries.find(
      (entry) => entry.day_number === (nextYear === initialYear ? initialSelectedDay : 1),
    );
    const day = nextYear === initialYear ? initialSelectedDay : 1;
    setSelectedDay(day);
    setDraft({
      headline: firstEntry?.story_headline ?? "",
      story: firstEntry?.story_text ?? "",
      photos: photoDraftsFromEntry(firstEntry),
    });
  }

  function editTradition(tradition: DecemberMagicTraditionRow) {
    setEditingTradition({
      id: tradition.id,
      title: tradition.idea,
      details: tradition.details ?? "",
    });
  }

  const updatePhoto = useCallback(
    (key: string, update: (photo: PhotoDraft) => PhotoDraft) => {
      setDraft((current) => ({
        ...current,
        photos: current.photos.map((photo) =>
          photo.key === key ? update(photo) : photo,
        ),
      }));
    },
    [],
  );

  const releaseDraftPreviews = useCallback(() => {
    for (const photo of draft.photos) {
      if (!photo.previewUrl) continue;
      URL.revokeObjectURL(photo.previewUrl);
      previewUrlsRef.current = previewUrlsRef.current.filter(
        (url) => url !== photo.previewUrl,
      );
    }
  }, [draft.photos]);

  function selectDay(day: number) {
    releaseDraftPreviews();
    setSelectedDay(day);
    const entry = entries.find((item) => item.day_number === day);
    setDraft({
      headline: entry?.story_headline ?? "",
      story: entry?.story_text ?? "",
      photos: photoDraftsFromEntry(entry),
    });
  }

  const applyFiles = useCallback(
    async (files: FileList | File[]) => {
      if (saving || processingPhotos) return;
      const candidates = Array.from(files)
        .filter(
          (file) =>
            file.type.startsWith("image/") ||
            /\.(heic|heif|jpg|jpeg|png|webp|gif)$/i.test(file.name),
        )
        .slice(0, Math.max(0, MAX_PHOTOS - draft.photos.length));
      if (!candidates.length) return;

      setProcessingPhotos(true);
      setFeedback(null);
      const processed: PhotoDraft[] = [];
      for (const file of candidates) {
        let sourceFile = file;
        const isHeic =
          /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
        if (isHeic) {
          try {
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
          } catch (error) {
            showFeedback(
              `Could not convert HEIC photo: ${formatSupabaseError(error)}`,
              true,
            );
            continue;
          }
        }

        try {
          const compressed = await imageCompression(sourceFile, {
            maxWidthOrHeight: 1600,
            maxSizeMB: 0.45,
            useWebWorker: false,
            fileType: "image/webp",
          });
          const webpFile = new File([compressed], "photo.webp", {
            type: "image/webp",
          });
          const previewUrl = URL.createObjectURL(webpFile);
          previewUrlsRef.current.push(previewUrl);
          processed.push({
            key: crypto.randomUUID(),
            url: null,
            file: webpFile,
            previewUrl,
            caption: "",
          });
        } catch (error) {
          showFeedback(
            `Could not prepare photo: ${formatSupabaseError(error)}`,
            true,
          );
        }
      }
      if (processed.length) {
        setDraft((current) => ({
          ...current,
          photos: [...current.photos, ...processed].slice(0, MAX_PHOTOS),
        }));
      }
      setProcessingPhotos(false);
    },
    [draft.photos.length, processingPhotos, saving, showFeedback],
  );

  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const items = event.clipboardData?.items;
      if (
        !items ||
        draft.photos.length >= MAX_PHOTOS ||
        processingPhotos ||
        saving
      ) {
        return;
      }
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            void applyFiles([file]);
            return;
          }
        }
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [applyFiles, draft.photos.length, processingPhotos, saving]);

  const saveEntry = useCallback(async () => {
    if (saving || processingPhotos) return;
    const hasContent =
      draft.headline.trim() || draft.story.trim() || draft.photos.length > 0;
    if (!hasContent) {
      showFeedback("Add a story or photo before saving.", true);
      return;
    }

    setSaving(true);
    setFeedback(null);
    const supabase = createBrowserClientInstance();
    const { user, error: authError } = await requireAuthUser(supabase);
    if (authError || !user) {
      setSaving(false);
      showFeedback(formatSupabaseError(authError ?? "Not signed in"), true);
      return;
    }

    const savedPhotos: DecemberMagicPhoto[] = [];
    for (const photo of draft.photos) {
      if (photo.file) {
        const upload = await uploadDecemberMagicImageFromFile(
          supabase,
          user.id,
          photo.file,
        );
        if (upload.error || !upload.publicUrl) {
          setSaving(false);
          showFeedback(
            formatSupabaseError(upload.error ?? "Photo upload failed"),
            true,
          );
          return;
        }
        savedPhotos.push({ url: upload.publicUrl, caption: photo.caption });
      } else if (photo.url) {
        savedPhotos.push({ url: photo.url, caption: photo.caption });
      }
    }

    const result = await upsertDecemberMagicEntry(supabase, {
      year,
      day_number: selectedDay,
      story_headline: draft.headline,
      story_text: draft.story,
      photos: savedPhotos,
    });
    setSaving(false);
    if (result.error || !result.data) {
      showFeedback(
        formatSupabaseError(result.error ?? "Could not save this story."),
        true,
      );
      return;
    }

    releaseDraftPreviews();
    setDraft({
      headline: result.data.story_headline ?? "",
      story: result.data.story_text ?? "",
      photos: photoDraftsFromEntry(result.data),
    });
    setEntries((current) =>
      [
        ...current.filter(
          (entry) => entry.day_number !== result.data!.day_number,
        ),
        result.data!,
      ].sort((a, b) => a.day_number - b.day_number),
    );
    showFeedback(`Day ${String(selectedDay).padStart(2, "0")} saved.`);
  }, [
    draft,
    processingPhotos,
    releaseDraftPreviews,
    saving,
    selectedDay,
    showFeedback,
    year,
  ]);

  useSaveKeyboardShortcut(true, saving || processingPhotos, saveEntry);

  async function addTradition(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const idea = traditionDraft.trim();
    if (!idea) return;
    const result = await addDecemberMagicTradition(
      createBrowserClientInstance(),
      year,
      idea,
      traditionDetailsDraft,
    );
    if (result.error || !result.data) {
      showFeedback(
        formatSupabaseError(result.error ?? "Could not add that idea."),
        true,
      );
      return;
    }
    setTraditions((current) => [...current, result.data!]);
    setTraditionDraft("");
    setTraditionDetailsDraft("");
    setNewTraditionDetailsOpen(false);
    showFeedback("A little December idea was added.");
  }

  async function saveTradition(id: string) {
    if (!editingTradition || editingTradition.id !== id || savingTraditionId) {
      return;
    }
    const { title, details } = editingTradition;
    setSavingTraditionId(id);
    const result = await updateDecemberMagicTradition(
      createBrowserClientInstance(),
      id,
      title,
      details,
    );
    setSavingTraditionId((current) => (current === id ? null : current));
    if (result.error || !result.data) {
      showFeedback(
        formatSupabaseError(result.error ?? "Could not save that tradition."),
        true,
      );
      return;
    }
    setTraditions((current) =>
      current.map((item) =>
        item.id === id ? result.data! : item,
      ),
    );
    setEditingTradition((current) => (current?.id === id ? null : current));
  }

  async function toggleTradition(tradition: DecemberMagicTraditionRow) {
    const result = await setDecemberMagicTraditionDone(
      createBrowserClientInstance(),
      tradition.id,
      !tradition.is_done,
    );
    if (result.error || !result.data) {
      showFeedback(
        formatSupabaseError(result.error ?? "Could not update that tradition."),
        true,
      );
      return;
    }
    setTraditions((current) =>
      current.map((item) => (item.id === result.data!.id ? result.data! : item)),
    );
  }

  async function removeTradition(tradition: DecemberMagicTraditionRow) {
    const originalIndex = traditions.findIndex(
      (item) => item.id === tradition.id,
    );
    setTraditions((current) =>
      current.filter((item) => item.id !== tradition.id),
    );
    setEditingTradition((current) =>
      current?.id === tradition.id ? null : current,
    );
    const result = await deleteDecemberMagicTradition(
      createBrowserClientInstance(),
      tradition.id,
    );
    if (result.error) {
      setTraditions((current) =>
        current.some((item) => item.id === tradition.id)
          ? current
          : [
              ...current.slice(0, originalIndex),
              tradition,
              ...current.slice(originalIndex),
            ],
      );
      showFeedback(formatSupabaseError(result.error), true);
      return;
    }
    showFeedback("Tradition removed.");
  }

  async function uploadMoviePoster(file: File): Promise<string | null> {
    const supabase = createBrowserClientInstance();
    const { user, error: authError } = await requireAuthUser(supabase);
    if (authError || !user) {
      showFeedback(
        formatSupabaseError(authError ?? "Not signed in"),
        true,
      );
      return null;
    }
    const result = await uploadDecemberMagicMoviePosterFromFile(
      supabase,
      user.id,
      file,
    );
    if (result.error || !result.publicUrl) {
      showFeedback(
        formatSupabaseError(result.error ?? "Could not upload the poster."),
        true,
      );
      return null;
    }
    return result.publicUrl;
  }

  async function addMovie(
    title: string,
    note: string,
    posterFile: File | null,
  ): Promise<boolean> {
    const posterUrl = posterFile ? await uploadMoviePoster(posterFile) : null;
    if (posterFile && !posterUrl) return false;
    const result = await createDecemberMagicMovie(
      createBrowserClientInstance(),
      { year, title, note, poster_url: posterUrl },
    );
    if (result.error || !result.data) {
      showFeedback(
        formatSupabaseError(result.error ?? "Could not add that movie."),
        true,
      );
      return false;
    }
    setMovies((current) => [result.data!, ...current]);
    return true;
  }

  async function updateMovie(
    movieId: string,
    title: string,
    note: string,
    posterUrl: string | null,
    posterFile: File | null,
  ): Promise<boolean> {
    const uploadedPosterUrl = posterFile
      ? await uploadMoviePoster(posterFile)
      : posterUrl;
    if (posterFile && !uploadedPosterUrl) return false;
    const result = await updateDecemberMagicMovie(
      createBrowserClientInstance(),
      {
        id: movieId,
        year,
        title,
        note,
        poster_url: uploadedPosterUrl,
      },
    );
    if (result.error || !result.data) {
      showFeedback(
        formatSupabaseError(result.error ?? "Could not update that movie."),
        true,
      );
      return false;
    }
    setMovies((current) =>
      current.map((item) => (item.id === movieId ? result.data! : item)),
    );
    return true;
  }

  async function toggleMovieWatched(movie: DecemberMagicMovieRow) {
    const result = await toggleDecemberMagicMovieWatched(
      createBrowserClientInstance(),
      movie.id,
      year,
      !movie.is_watched,
    );
    if (result.error || !result.data) {
      showFeedback(
        formatSupabaseError(result.error ?? "Could not update that movie."),
        true,
      );
      return;
    }
    setMovies((current) =>
      current.map((item) => (item.id === movie.id ? result.data! : item)),
    );
  }

  async function removeMovie(movie: DecemberMagicMovieRow): Promise<boolean> {
    const result = await deleteDecemberMagicMovie(
      createBrowserClientInstance(),
      movie.id,
      year,
    );
    if (result.error) {
      showFeedback(formatSupabaseError(result.error), true);
      return false;
    }
    setMovies((current) => current.filter((item) => item.id !== movie.id));
    return true;
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 bg-[#FAF8F5] px-4 py-8 pb-28 sm:px-6 sm:py-10">
      <header className="mb-9 border-b border-stone-200 pb-6">
        <p className="font-mono text-[10px] tracking-[0.22em] text-stone-500 uppercase">
          A December keepsake · {year}
        </p>
        <h1 className="mt-2 font-serif text-4xl font-medium tracking-tight text-stone-900 sm:text-5xl">
          December Magic
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-stone-600">
          Make room for the small things you want to remember.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {yearOptions.map((option) => (
            <button
              key={option}
              type="button"
              disabled={switchingYear}
              onClick={() => void switchYear(option)}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${
                year === option
                  ? "border-stone-900 bg-stone-900 text-white"
                  : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </header>

      <section aria-labelledby="traditions-heading">
        <div className="mb-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2
              id="traditions-heading"
              className="font-serif text-xl font-medium tracking-tight text-stone-900"
            >
              Festive Traditions
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {!traditionsCollapsed ? (
                <button
                  type="button"
                  onClick={() =>
                    setTraditionsNotesCollapsed((collapsed) => !collapsed)
                  }
                  aria-pressed={!traditionsNotesCollapsed}
                  className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white/80 px-3 py-1 text-xs font-medium text-stone-600 transition hover:bg-stone-50 hover:text-stone-900"
                >
                  {traditionsNotesCollapsed ? (
                    <ChevronDown className="size-3.5" aria-hidden />
                  ) : (
                    <ChevronUp className="size-3.5" aria-hidden />
                  )}
                  {traditionsNotesCollapsed ? "Show notes" : "Hide notes"}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() =>
                  setTraditionsCollapsed((collapsed) => !collapsed)
                }
                aria-expanded={!traditionsCollapsed}
                aria-controls="traditions-cards"
                className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white/80 px-3 py-1 text-xs font-medium text-stone-600 transition hover:bg-stone-50 hover:text-stone-900"
              >
                {traditionsCollapsed ? (
                  <ChevronDown className="size-3.5" aria-hidden />
                ) : (
                  <ChevronUp className="size-3.5" aria-hidden />
                )}
                {traditionsCollapsed
                  ? `Show traditions (${traditions.length})`
                  : "Collapse cards"}
              </button>
            </div>
          </div>
          <p className="mt-1 text-sm text-stone-600">
            Little rituals &amp; cozy December magic to savor
          </p>
          <form
            onSubmit={(event) => void addTradition(event)}
            className="mt-4 flex max-w-2xl gap-2"
          >
            <input
              value={traditionDraft}
              onChange={(event) => setTraditionDraft(event.target.value)}
              placeholder="Jot down one festive tradition or cozy idea..."
              aria-label="A festive tradition or cozy idea"
              className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-stone-800 placeholder:text-stone-400 focus:border-stone-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!traditionDraft.trim()}
              className="rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-stone-700 disabled:opacity-40"
            >
              Add
            </button>
          </form>
          <button
            type="button"
            onClick={() => setNewTraditionDetailsOpen((open) => !open)}
            className="mt-2 text-xs font-medium text-stone-500 transition hover:text-stone-800"
          >
            {newTraditionDetailsOpen ? "− Hide details" : "+ Add details"}
          </button>
          {newTraditionDetailsOpen ? (
            <label className="mt-2 block max-w-2xl">
              <span className="sr-only">New tradition details</span>
              <textarea
                value={traditionDetailsDraft}
                onChange={(event) => setTraditionDetailsDraft(event.target.value)}
                placeholder="Add notes, supplies, or links..."
                rows={2}
                className="w-full resize-y rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-stone-700 placeholder:text-stone-400 focus:border-stone-400 focus:outline-none"
              />
            </label>
          ) : null}
        </div>

        <div
          id="traditions-cards"
          aria-hidden={traditionsCollapsed}
          inert={traditionsCollapsed}
          className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
            traditionsCollapsed
              ? "grid-rows-[0fr] opacity-0"
              : "grid-rows-[1fr] opacity-100"
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            {traditions.length ? (
              <ul className="flex snap-x gap-3 overflow-x-auto pb-3">
                {traditions.map((tradition) => (
                  <li
                    key={tradition.id}
                    className={`group relative ${
                      traditionsNotesCollapsed &&
                      editingTradition?.id !== tradition.id
                        ? "min-h-[104px]"
                        : "min-h-[110px]"
                    } min-w-[210px] max-w-[240px] snap-start rounded-2xl border border-stone-200/90 p-4 shadow-xs transition ${
                      tradition.is_done
                        ? "bg-[#FCFBF9] text-stone-500"
                        : "bg-white text-stone-800"
                    }`}
                  >
                    {editingTradition?.id === tradition.id ? (
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          void saveTradition(tradition.id);
                        }}
                        className="space-y-2"
                      >
                        <label className="block">
                          <span className="sr-only">Tradition title</span>
                          <input
                            autoFocus
                            value={editingTradition.title}
                            onChange={(event) =>
                              setEditingTradition((current) =>
                                current?.id === tradition.id
                                  ? { ...current, title: event.target.value }
                                  : current,
                              )
                            }
                            aria-label="Tradition title"
                            className="w-full rounded-md border border-stone-200 bg-[#FCFBF9] px-2 py-1.5 text-sm text-stone-800 focus:border-stone-400 focus:outline-none"
                          />
                        </label>
                        <label className="block">
                          <span className="sr-only">Tradition details</span>
                          <textarea
                            value={editingTradition.details}
                            onChange={(event) =>
                              setEditingTradition((current) =>
                                current?.id === tradition.id
                                  ? { ...current, details: event.target.value }
                                  : current,
                              )
                            }
                            onKeyDown={(event) => {
                              if (
                                (event.metaKey || event.ctrlKey) &&
                                event.key === "Enter"
                              ) {
                                event.preventDefault();
                                void saveTradition(tradition.id);
                              }
                            }}
                            placeholder="Add notes, supplies, or links..."
                            rows={3}
                            aria-label="Tradition details"
                            className="w-full resize-y rounded-lg border border-stone-200 bg-[#FCFBF9] px-2.5 py-2 text-xs leading-relaxed text-stone-700 placeholder:text-stone-400 focus:border-stone-400 focus:outline-none"
                          />
                        </label>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingTradition(null)}
                            disabled={savingTraditionId === tradition.id}
                            className="rounded-md px-2 py-1 text-[11px] font-medium text-stone-500 hover:bg-stone-100 disabled:opacity-50"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={savingTraditionId === tradition.id}
                            className="rounded-md bg-stone-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-stone-700 disabled:opacity-50"
                          >
                            {savingTraditionId === tradition.id
                              ? "Saving…"
                              : "Save"}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => editTradition(tradition)}
                          aria-label={`Edit tradition title: ${tradition.idea}`}
                          className={`min-h-12 w-full cursor-pointer pr-14 text-left text-sm leading-relaxed transition hover:text-stone-600 ${
                            tradition.is_done
                              ? "line-through decoration-stone-300"
                              : ""
                          }`}
                        >
                          {tradition.idea}
                        </button>
                        <div className="mt-3 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => void toggleTradition(tradition)}
                            aria-label={
                              tradition.is_done
                                ? "Mark tradition not done"
                                : "Mark tradition done"
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                              tradition.is_done
                                ? "border-amber-200 bg-amber-50 text-amber-800"
                                : "border-stone-200 text-stone-500 hover:border-amber-200 hover:text-amber-800"
                            }`}
                          >
                            {tradition.is_done ? (
                              <Check className="size-3" aria-hidden />
                            ) : (
                              <Sparkles className="size-3" aria-hidden />
                            )}
                            {tradition.is_done ? "Undo" : "Savor"}
                          </button>
                          {tradition.is_done ? (
                            <span className="text-[10px] font-medium text-amber-800">
                              ✓ Done
                            </span>
                          ) : null}
                        </div>
                        {tradition.details?.trim() &&
                        !traditionsNotesCollapsed ? (
                          <p className="mt-3 whitespace-pre-line border-t border-stone-100 pt-3 text-xs leading-relaxed text-stone-600">
                            {tradition.details}
                          </p>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => editTradition(tradition)}
                          className="mt-2 text-[11px] font-medium text-stone-500 transition hover:text-stone-800"
                        >
                          {tradition.details?.trim() ? "Edit" : "+ Add note"}
                        </button>
                      </>
                    )}
                    <div className="absolute right-2 top-2 flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => void removeTradition(tradition)}
                        aria-label={`Delete ${tradition.idea}`}
                        className="rounded-md p-1 text-stone-400 opacity-100 transition hover:bg-stone-100 hover:text-red-600 focus:opacity-100 focus:outline-none sm:opacity-0 sm:group-hover:opacity-100"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl border border-dashed border-stone-300 bg-white/60 px-4 py-7 text-center text-sm text-stone-500">
                Your little rituals will gather here.
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="mt-10 grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_250px]">
        <div className="min-w-0 space-y-10">
      <section aria-labelledby="journal-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2
              id="journal-heading"
              className="font-serif text-2xl font-medium tracking-tight text-stone-900"
            >
              December Daily
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              One day, one small story, one page at a time.
            </p>
          </div>
          <span className="font-mono text-[10px] tracking-[0.16em] text-stone-500 uppercase">
            01 — 31 · {year}
          </span>
        </div>

        <nav
          aria-label="December days"
          className="mb-4 flex snap-x gap-2 overflow-x-auto pb-2"
        >
          {DAYS.map((day) => {
            const entry = entries.find((item) => item.day_number === day);
            const hasMemory = entry ? rowHasMemory(entry) : false;
            const active = selectedDay === day;
            return (
              <button
                key={day}
                type="button"
                disabled={saving || processingPhotos}
                onClick={() => selectDay(day)}
                aria-label={`Day ${String(day).padStart(2, "0")}`}
                aria-current={active ? "date" : undefined}
                className={`relative flex size-11 shrink-0 snap-start items-center justify-center rounded-full border font-mono text-xs transition ${
                  active
                    ? "border-stone-900 bg-stone-900 text-white"
                    : "border-stone-200 bg-white text-stone-600 hover:border-stone-400"
                }`}
              >
                {String(day).padStart(2, "0")}
                {hasMemory ? (
                  <span
                    aria-hidden
                    className={`absolute bottom-1 size-1 rounded-full ${
                      active ? "bg-amber-200" : "bg-amber-600"
                    }`}
                  />
                ) : null}
              </button>
            );
          })}
        </nav>

        <article className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-7">
          <div className="mb-5 border-b border-stone-200/80 pb-4">
            <p className="font-mono text-[10px] font-medium tracking-[0.2em] text-stone-500 uppercase">
              {dayStamp(year, selectedDay)}
            </p>
            <label className="sr-only" htmlFor="december-story-headline">
              Story headline
            </label>
            <input
              id="december-story-headline"
              value={draft.headline}
              disabled={saving}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  headline: event.target.value,
                }))
              }
              placeholder="A small headline for today…"
              className="mt-3 w-full border-0 bg-transparent p-0 font-serif text-2xl font-medium tracking-tight text-stone-900 outline-none placeholder:text-stone-300 focus:ring-0 sm:text-3xl"
            />
          </div>

          <label
            htmlFor="december-story-text"
            className="mb-2 block font-mono text-[10px] font-medium tracking-[0.18em] text-stone-500 uppercase"
          >
            Story / Journal
          </label>
          <textarea
            id="december-story-text"
            value={draft.story}
            disabled={saving}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                story: event.target.value,
              }))
            }
            placeholder="What did today feel like? Begin anywhere — a smell, a conversation, a little thing you want to keep."
            rows={7}
            className="w-full resize-y rounded-xl border border-stone-200/80 bg-[#FCFBF9] px-4 py-3.5 text-sm leading-7 text-stone-800 placeholder:text-stone-400 focus:border-stone-400 focus:outline-none disabled:opacity-60"
          />

          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="font-mono text-[10px] font-medium tracking-[0.18em] text-stone-500 uppercase">
                Little photo strip
              </p>
              <span className="text-[11px] text-stone-500">
                {draft.photos.length} / {MAX_PHOTOS}
              </span>
            </div>
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragOver(false);
                if (!saving && event.dataTransfer.files.length) {
                  void applyFiles(event.dataTransfer.files);
                }
              }}
              className={`flex min-h-32 flex-wrap items-start gap-4 rounded-xl border border-dashed p-3 transition sm:p-4 ${
                dragOver
                  ? "border-amber-400 bg-amber-50/60"
                  : "border-stone-200 bg-stone-50/60"
              }`}
            >
              {draft.photos.map((photo) => (
                <PhotoFrame
                  key={photo.key}
                  src={photo.previewUrl ?? photo.url ?? ""}
                  caption={photo.caption}
                  captionInput
                  disabled={saving}
                  onCaptionChange={(caption) =>
                    updatePhoto(photo.key, (current) => ({
                      ...current,
                      caption,
                    }))
                  }
                  onRemove={() => {
                    if (photo.previewUrl) {
                      URL.revokeObjectURL(photo.previewUrl);
                      previewUrlsRef.current = previewUrlsRef.current.filter(
                        (url) => url !== photo.previewUrl,
                      );
                    }
                    setDraft((current) => ({
                      ...current,
                      photos:
                        current.photos.filter((item) => item.key !== photo.key),
                    }));
                  }}
                />
              ))}
              {draft.photos.length < MAX_PHOTOS ? (
                <button
                  type="button"
                  disabled={processingPhotos || saving}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-[11rem] w-[9.5rem] shrink-0 flex-col items-center justify-center gap-2 rounded-xl border border-stone-200 bg-white/80 text-stone-600 transition hover:bg-white disabled:opacity-50"
                >
                  <ImagePlus className="size-5" aria-hidden />
                  <span className="text-xs font-medium">
                    {processingPhotos ? "Preparing…" : "Drop · paste · click"}
                  </span>
                </button>
              ) : null}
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
            <p className="mt-2 text-xs text-stone-500">
              Up to four photos · paste with ⌘V / Ctrl+V
            </p>
          </div>

          <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200/80 pt-4">
            <p className="text-xs text-stone-500">
              ⌘S / Ctrl+S · ⌘↵ / Ctrl+↵ to save
            </p>
            <button
              type="button"
              onClick={() => void saveEntry()}
              disabled={saving || processingPhotos}
              className="rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-stone-700 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save this day"}
            </button>
          </footer>
        </article>
      </section>

      <section aria-labelledby="shelf-heading">
        <div className="mb-4 flex items-end justify-between border-b border-stone-200 pb-3">
          <div>
            <h2
              id="shelf-heading"
              className="font-serif text-2xl font-medium tracking-tight text-stone-900"
            >
              December Story Shelf
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              A growing album of the days you want to keep.
            </p>
          </div>
          <span className="font-mono text-[10px] tabular-nums text-stone-500">
            {entries.filter(rowHasMemory).length.toString().padStart(2, "0")}
          </span>
        </div>
        {entries.filter(rowHasMemory).length ? (
          <div className="space-y-4">
            {entries
              .filter(rowHasMemory)
              .sort((a, b) => a.day_number - b.day_number)
              .map((entry) => (
                <article
                  key={entry.id}
                  className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-6"
                >
                  <header className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] font-medium tracking-[0.2em] text-stone-500 uppercase">
                        Day {String(entry.day_number).padStart(2, "0")}
                      </p>
                      {entry.story_headline ? (
                        <h3 className="mt-1 font-serif text-xl font-medium text-stone-900">
                          {entry.story_headline}
                        </h3>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      disabled={saving || processingPhotos}
                      onClick={() => {
                        selectDay(entry.day_number);
                        document
                          .getElementById("journal-heading")
                          ?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      className="shrink-0 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-50 hover:text-stone-900"
                    >
                      Edit
                    </button>
                  </header>
                  {entry.story_text ? (
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-stone-700">
                      {entry.story_text}
                    </p>
                  ) : null}
                  {entry.photos.length ? (
                    <div className="mt-4 flex gap-3 overflow-x-auto pb-2">
                      {entry.photos.map((photo, index) => (
                        <PhotoFrame
                          key={`${entry.id}-${index}`}
                          src={photo.url}
                          caption={photo.caption}
                        />
                      ))}
                    </div>
                  ) : null}
                </article>
              ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white/60 px-4 py-10 text-center">
            <p className="font-serif text-lg text-stone-700">
              The shelf is waiting for its first story.
            </p>
            <p className="mt-1 text-sm text-stone-500">
              Choose a day above and save a few words or a photo.
            </p>
          </div>
        )}
      </section>
        </div>
        <ChristmasMoviesSidebar
          movies={movies}
          onAddMovie={addMovie}
          onUpdateMovie={updateMovie}
          onToggleWatched={toggleMovieWatched}
          onDeleteMovie={removeMovie}
        />
      </div>

      <DecemberMagicClosingReflections
        key={year}
        year={year}
        initial={reflection}
        onFeedback={showFeedback}
      />

      {feedback ? (
        <div
          role={feedback.error ? "alert" : "status"}
          className={`fixed bottom-6 left-1/2 z-[90] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl border px-4 py-3 text-center text-sm shadow-lg ${
            feedback.error
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-stone-700 bg-stone-900 text-white"
          }`}
        >
          {feedback.message}
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="ml-3 font-medium opacity-70 hover:opacity-100"
          >
            ×
          </button>
        </div>
      ) : null}
    </main>
  );
}
