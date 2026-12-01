"use client";

import imageCompression from "browser-image-compression";
import { BookOpen, ImagePlus, Search, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { saveLibraryBook } from "@/lib/supabase/queries/library";
import {
  getLibraryCoverPublicUrl,
  libraryCoverObjectPath,
  uploadLibraryCover,
} from "@/lib/supabase/storage/library-covers";
import type {
  LibraryBook,
  LibraryBookStatus,
} from "@/lib/supabase/types/library";
import { todayLocalDateIso } from "@/lib/tidy/backdate-dates";
import {
  invokeFormSubmitHandler,
  useSaveKeyboardShortcut,
} from "@/lib/ui/use-save-keyboard-shortcut";

type OpenLibraryCover = {
  cover_i: number;
  title: string;
  author_name?: string[];
  first_publish_year?: number;
};

type PendingCover = {
  file: File;
  preview: string;
};

const rewardPresets = [15, 30, 50, 75];
const labelClass = "text-xs font-medium text-stone-700";
const inputClass =
  "h-10 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm text-stone-900 placeholder:text-stone-400 outline-none focus:border-stone-400";
const statusLabels: Record<LibraryBookStatus, string> = {
  reading: "Currently Reading",
  tbr: "TBR",
  read: "Read",
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not preview this cover."));
    };
    reader.onerror = () => reject(new Error("Could not read this cover."));
    reader.readAsDataURL(file);
  });
}

function isValidFinishedDate(value: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/.test(value)) {
    return false;
  }
  const [yearText, monthText, dayText] = value.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  if (year < 1) return false;
  if (value.length === 7) return true;
  const leapYear =
    year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthLengths = [
    31,
    leapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  return Number(dayText) <= monthLengths[month - 1];
}

export function LibraryBookModal({
  book,
  initialStatus,
  initialFinishedYear,
  onClose,
  onSaved,
}: {
  book: LibraryBook | null;
  initialStatus: LibraryBookStatus;
  initialFinishedYear: number | null;
  onClose: () => void;
  onSaved: (
    book: LibraryBook,
    pointsChanged: boolean,
    keepOpen?: boolean,
  ) => void;
}) {
  const formId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const supabase = createBrowserClientInstance();
  const today = todayLocalDateIso();
  const [title, setTitle] = useState(book?.title ?? "");
  const [author, setAuthor] = useState(book?.author ?? "");
  const [status, setStatus] = useState<LibraryBookStatus>(
    book?.status ?? initialStatus,
  );
  const [coverUrl, setCoverUrl] = useState(book?.cover_url ?? "");
  const [rewardPoints, setRewardPoints] = useState(
    String(book?.reward_points ?? 30),
  );
  const [finishedYear, setFinishedYear] = useState(
    book?.finished_year != null
      ? String(book.finished_year)
      : initialFinishedYear != null
        ? String(initialFinishedYear)
        : "",
  );
  const [finishedDate, setFinishedDate] = useState(book?.finished_date ?? "");
  const [rating, setRating] = useState(
    book?.rating ? String(book.rating) : "",
  );
  const [notes, setNotes] = useState(book?.notes ?? "");
  const [coverResults, setCoverResults] = useState<OpenLibraryCover[]>([]);
  const [pendingCover, setPendingCover] = useState<PendingCover | null>(null);
  const [searching, setSearching] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const applyCoverFile = useCallback(async (file: File) => {
    if (
      !file.type.startsWith("image/") &&
      !/\.(heic|heif|jpg|jpeg|png|webp|gif)$/i.test(file.name)
    ) {
      setErrorMessage("Choose an image file for the book cover.");
      return;
    }

    setErrorMessage("");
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
        maxWidthOrHeight: 1600,
        maxSizeMB: 0.8,
        useWebWorker: false,
        fileType: "image/webp",
      });
      const webpFile = new File(
        [compressed],
        `library-cover-${crypto.randomUUID()}.webp`,
        { type: "image/webp" },
      );
      setPendingCover({
        file: webpFile,
        preview: await readFileAsDataUrl(webpFile),
      });
      setCoverUrl("");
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
        .filter((item) => item.type.startsWith("image/"))
        .map((item) => item.getAsFile())
        .find((file): file is File => Boolean(file));
      if (!image) return;
      event.preventDefault();
      void applyCoverFile(image);
    }

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [applyCoverFile]);

  async function findCovers() {
    if (!title.trim()) {
      setErrorMessage("Add a title before looking for a cover.");
      return;
    }
    setSearching(true);
    setErrorMessage("");
    setCoverResults([]);
    try {
      const params = new URLSearchParams({
        title: title.trim(),
        author: author.trim(),
        limit: "6",
      });
      const response = await fetch(
        `https://openlibrary.org/search.json?${params.toString()}`,
      );
      if (!response.ok) {
        throw new Error(`Open Library search failed (${response.status}).`);
      }
      const payload = (await response.json()) as {
        docs?: Array<OpenLibraryCover & { cover_i?: number }>;
      };
      setCoverResults(
        (payload.docs ?? [])
          .filter(
            (result): result is OpenLibraryCover =>
              Number.isInteger(result.cover_i),
          )
          .slice(0, 6),
      );
      if (!payload.docs?.some((result) => Number.isInteger(result.cover_i))) {
        setErrorMessage("No covers found. Try a shorter title or upload one.");
      }
    } catch (error) {
      setErrorMessage(formatSupabaseError(error));
    } finally {
      setSearching(false);
    }
  }

  const handleSave = useCallback(async (addAnother = false) => {
    const parsedReward = Number(rewardPoints);
    const parsedYear =
      finishedYear.trim() === "" ? null : Number(finishedYear.trim());
    const parsedRating = rating ? Number(rating) : null;

    if (!title.trim()) {
      setErrorMessage("Book title is required.");
      return;
    }
    if (!Number.isInteger(parsedReward) || parsedReward < 0) {
      setErrorMessage("Reward points must be a whole number of 0 or more.");
      return;
    }
    if (
      parsedYear !== null &&
      (!Number.isInteger(parsedYear) || parsedYear < 1)
    ) {
      setErrorMessage("Finished year must be a positive whole number.");
      return;
    }
    if (status === "read" && finishedDate && !isValidFinishedDate(finishedDate)) {
      setErrorMessage("Finished date must use YYYY-MM or YYYY-MM-DD.");
      return;
    }
    if (
      parsedRating !== null &&
      (!Number.isInteger(parsedRating) ||
        parsedRating < 1 ||
        parsedRating > 5)
    ) {
      setErrorMessage("Rating must be between 1 and 5 stars.");
      return;
    }

    setLoading(true);
    setErrorMessage("");
    let uploadedCoverUrl = coverUrl || null;

    if (pendingCover) {
      const auth = await supabase.auth.getUser();
      if (auth.error || !auth.data.user) {
        setLoading(false);
        setErrorMessage(formatSupabaseError(auth.error ?? "Not signed in."));
        return;
      }
      const objectPath = libraryCoverObjectPath(
        auth.data.user.id,
        crypto.randomUUID(),
      );
      const upload = await uploadLibraryCover(
        supabase,
        objectPath,
        pendingCover.file,
      );
      if (upload.error) {
        setLoading(false);
        setErrorMessage(formatSupabaseError(upload.error));
        return;
      }
      uploadedCoverUrl = getLibraryCoverPublicUrl(supabase, objectPath);
    }

    const result = await saveLibraryBook(supabase, {
      id: book?.id,
      title,
      author,
      status,
      cover_url: uploadedCoverUrl,
      reward_points: parsedReward,
      finished_year:
        status === "read"
          ? parsedYear ??
            (finishedDate
              ? Number(finishedDate.slice(0, 4))
              : Number(today.slice(0, 4)))
          : null,
      finished_date:
        status === "read" ? finishedDate.trim() || null : null,
      rating: parsedRating,
      notes,
    });
    setLoading(false);
    if (result.error || !result.data) {
      setErrorMessage(formatSupabaseError(result.error));
      return;
    }
    if (addAnother && !book) {
      setTitle("");
      setAuthor("");
      setCoverUrl("");
      setPendingCover(null);
      setFinishedDate("");
      setRating("");
      setNotes("");
      setCoverResults([]);
      setErrorMessage("");
      onSaved(result.data.book, result.data.pointsChanged, true);
      requestAnimationFrame(() => titleInputRef.current?.focus());
      return;
    }
    onSaved(result.data.book, result.data.pointsChanged);
  }, [
    rewardPoints,
    finishedYear,
    rating,
    title,
    status,
    finishedDate,
    supabase,
    coverUrl,
    pendingCover,
    author,
    notes,
    today,
    onSaved,
    book,
  ]);

  useSaveKeyboardShortcut(true, loading, () =>
    invokeFormSubmitHandler(() => handleSave()),
  );

  const displayedCover = pendingCover?.preview || coverUrl;
  const pointsAlreadyAwarded = Boolean(book?.points_awarded);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-stone-950/30 p-3 backdrop-blur-sm"
      onMouseDown={(event) =>
        event.target === event.currentTarget && onClose()
      }
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4 sm:px-6">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-stone-500">
              {book ? "Edit your shelf" : "A new book"}
            </p>
            <h2 className="mt-1 font-serif text-xl font-medium text-stone-900">
              {book ? "Book Details" : "Add a Book"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
            aria-label="Close book editor"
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
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className={labelClass}>Title *</span>
              <input
                ref={titleInputRef}
                autoFocus
                required
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className={inputClass}
                placeholder="The book you can't stop thinking about"
              />
            </label>
            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className={labelClass}>Author</span>
              <input
                value={author}
                onChange={(event) => setAuthor(event.target.value)}
                className={inputClass}
                placeholder="Author name"
              />
            </label>
          </div>

          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={labelClass}>Book Cover</span>
              <button
                type="button"
                onClick={() => void findCovers()}
                disabled={searching || !title.trim()}
                className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-50 disabled:opacity-50"
              >
                <Search className="size-3.5" aria-hidden />
                {searching ? "Searching…" : "Find Cover"}
              </button>
            </div>
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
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
                const file = event.dataTransfer.files[0];
                if (file) void applyCoverFile(file);
              }}
              className={`flex cursor-pointer items-center gap-4 rounded-xl border border-dashed p-3 transition ${
                dragOver
                  ? "border-amber-700 bg-amber-50/70"
                  : "border-stone-300 bg-[#FCFBF9] hover:bg-stone-50"
              }`}
            >
              {displayedCover ? (
                <img
                  src={displayedCover}
                  alt="Selected book cover"
                  className="aspect-[2/3] w-16 rounded-r-sm border-l-2 border-stone-800/20 object-cover shadow-sm"
                />
              ) : (
                <div className="flex aspect-[2/3] w-16 items-center justify-center rounded-r-sm bg-stone-100 text-stone-400">
                  <BookOpen className="size-5" aria-hidden />
                </div>
              )}
              <span className="text-xs leading-relaxed text-stone-500">
                <span className="inline-flex items-center gap-1.5 font-medium text-stone-700">
                  <ImagePlus className="size-4" aria-hidden />
                  Drop, paste, or click to upload
                </span>
                <span className="mt-1 block">HEIC, JPEG, PNG, or WebP</span>
              </span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.heic,.heif"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void applyCoverFile(file);
                event.target.value = "";
              }}
            />
            {displayedCover ? (
              <button
                type="button"
                onClick={() => {
                  setCoverUrl("");
                  setPendingCover(null);
                }}
                className="text-xs text-stone-500 underline decoration-stone-300 underline-offset-2 hover:text-stone-800"
              >
                Remove selected cover
              </button>
            ) : null}
            {coverResults.length ? (
              <div className="grid grid-cols-3 gap-3 rounded-xl border border-stone-100 bg-[#FCFBF9] p-3 sm:grid-cols-6">
                {coverResults.map((result) => {
                  const imageUrl = `https://covers.openlibrary.org/b/id/${result.cover_i}-L.jpg`;
                  const isSelected = coverUrl === imageUrl;
                  return (
                    <button
                      type="button"
                      key={result.cover_i}
                      onClick={() => {
                        setCoverUrl(imageUrl);
                        setPendingCover(null);
                      }}
                      title={`${result.title}${result.author_name?.[0] ? ` — ${result.author_name[0]}` : ""}`}
                      className={`overflow-hidden rounded-r-sm border-l-2 border-stone-800/20 bg-white shadow-sm transition hover:-translate-y-0.5 ${
                        isSelected
                          ? "ring-2 ring-amber-700 ring-offset-2"
                          : ""
                      }`}
                    >
                      <img
                        src={imageUrl}
                        alt={`Cover of ${result.title}`}
                        loading="lazy"
                        className="aspect-[2/3] w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            ) : null}
          </section>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>Shelf Status</span>
              <select
                value={status}
                onChange={(event) => {
                  const nextStatus = event.target.value as LibraryBookStatus;
                  setStatus(nextStatus);
                  if (nextStatus === "read") {
                    if (!finishedDate) setFinishedDate(today);
                    if (!finishedYear) setFinishedYear(today.slice(0, 4));
                  } else {
                    setFinishedDate("");
                    setFinishedYear("");
                  }
                }}
                className={inputClass}
              >
                {(["reading", "tbr", "read"] as const).map((value) => (
                  <option key={value} value={value}>
                    {statusLabels[value]}
                  </option>
                ))}
              </select>
            </label>
            {status === "read" ? (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className={labelClass}>Finished Year</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={finishedYear}
                    onChange={(event) => setFinishedYear(event.target.value)}
                    className={inputClass}
                    placeholder={today.slice(0, 4)}
                  />
                </label>
                <label className="flex flex-col gap-1.5 sm:col-span-2">
                  <span className={labelClass}>Finished Date / Month</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={finishedDate}
                    onChange={(event) => setFinishedDate(event.target.value)}
                    className={inputClass}
                    placeholder="YYYY-MM or YYYY-MM-DD"
                  />
                </label>
              </>
            ) : null}
            <label className="flex flex-col gap-1.5">
              <span className={labelClass}>Rating</span>
              <select
                value={rating}
                onChange={(event) => setRating(event.target.value)}
                className={inputClass}
              >
                <option value="">Not rated</option>
                {[1, 2, 3, 4, 5].map((value) => (
                  <option key={value} value={value}>
                    {value} {value === 1 ? "star" : "stars"}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className={labelClass}>Tidy Guild Reward Points</span>
              {pointsAlreadyAwarded ? (
                <span className="text-[10px] text-emerald-700">
                  Already awarded · move back to TBR to reset
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {rewardPresets.map((points) => (
                <button
                  key={points}
                  type="button"
                  disabled={pointsAlreadyAwarded}
                  onClick={() => setRewardPoints(String(points))}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    rewardPoints === String(points)
                      ? "border-stone-900 bg-stone-900 text-white"
                      : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                  }`}
                >
                  +{points}
                </button>
              ))}
            </div>
            <input
              type="text"
              inputMode="numeric"
              value={rewardPoints}
              disabled={pointsAlreadyAwarded}
              onChange={(event) => setRewardPoints(event.target.value)}
              className={inputClass}
              aria-label="Reward points"
            />
          </section>

          <label className="flex flex-col gap-1.5">
            <span className={labelClass}>Reading Notes &amp; Thoughts</span>
            <textarea
              rows={4}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className="w-full resize-y rounded-lg border border-stone-200 p-3 text-sm leading-relaxed text-stone-900 outline-none focus:border-stone-400"
              placeholder="Favorite quotes, takeaways, why you want to read it..."
            />
          </label>

          {errorMessage ? (
            <p role="alert" className="text-sm text-red-700">
              {errorMessage}
            </p>
          ) : null}
        </form>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-stone-100 bg-stone-50/70 px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-3 py-2 text-sm text-stone-600 hover:bg-stone-100"
          >
            Cancel
          </button>
          {!book ? (
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleSave(true)}
              className="rounded-full border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
            >
              Save &amp; Add Another
            </button>
          ) : null}
          <button
            type="submit"
            form={formId}
            disabled={loading}
            className="rounded-full bg-stone-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-stone-700 disabled:opacity-50"
          >
            {loading ? "Saving…" : "Save Book"}
          </button>
        </div>
      </div>
    </div>
  );
}
