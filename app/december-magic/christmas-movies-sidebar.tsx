"use client";

import imageCompression from "browser-image-compression";
import { Check, ImagePlus, Shuffle, Trash2 } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

import type { DecemberMagicMovieRow } from "@/lib/supabase/types/december-magic";

type MoviePosterPickerProps = {
  posterUrl: string | null;
  posterFile: File | null;
  onFileChange: (file: File | null) => void;
  onRemovePoster: () => void;
  onProcessingChange?: (processing: boolean) => void;
  listenForPaste?: boolean;
  compact?: boolean;
};

async function preparePoster(file: File): Promise<File> {
  let source = file;
  if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) {
    const { heicTo } = await import("heic-to");
    const jpeg = await heicTo({
      blob: file,
      type: "image/jpeg",
      quality: 0.9,
    });
    source = new File([jpeg], "poster.jpg", { type: "image/jpeg" });
  }

  const compressed = await imageCompression(source, {
    maxWidthOrHeight: 800,
    maxSizeMB: 0.35,
    useWebWorker: false,
    fileType: "image/webp",
  });
  return new File([compressed], "poster.webp", { type: "image/webp" });
}

function MoviePosterPicker({
  posterUrl,
  posterFile,
  onFileChange,
  onRemovePoster,
  onProcessingChange,
  listenForPaste = false,
  compact = false,
}: MoviePosterPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<string | null>(null);
  const processingRef = useRef(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const applyFile = useCallback(
    async (file: File) => {
      if (processingRef.current) return;
      if (
        !file.type.startsWith("image/") &&
        !/\.(heic|heif|jpg|jpeg|png|webp)$/i.test(file.name)
      ) {
        setError("Choose an image file for the poster.");
        return;
      }

      processingRef.current = true;
      setProcessing(true);
      onProcessingChange?.(true);
      setError(null);
      try {
        const prepared = await preparePoster(file);
        if (previewRef.current) URL.revokeObjectURL(previewRef.current);
        const objectUrl = URL.createObjectURL(prepared);
        previewRef.current = objectUrl;
        setPreviewUrl(objectUrl);
        onFileChange(prepared);
      } catch (conversionError) {
        setError(
          conversionError instanceof Error
            ? conversionError.message
            : String(conversionError),
        );
      } finally {
        processingRef.current = false;
        setProcessing(false);
        onProcessingChange?.(false);
      }
    },
    [onFileChange, onProcessingChange],
  );

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  useEffect(() => {
    if (!listenForPaste) return;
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
  }, [applyFile, listenForPaste]);

  const previewSource = posterFile ? previewUrl : posterUrl;

  function removePoster() {
    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
    }
    setPreviewUrl(null);
    setError(null);
    onFileChange(null);
    onRemovePoster();
  }

  if (compact) {
    return (
      <div className="relative flex flex-col items-center">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={processing}
            aria-label="Attach movie poster"
            title={posterFile || posterUrl ? "Change poster" : "Attach poster"}
            className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-500 transition hover:bg-stone-50 disabled:opacity-50"
          >
            <ImagePlus className="size-4" aria-hidden />
          </button>
          {previewSource ? (
            <div className="relative size-8 overflow-hidden rounded-md border border-stone-200">
              <Image
                src={previewSource}
                alt="Selected movie poster"
                fill
                unoptimized
                sizes="36px"
                className="object-cover"
              />
            </div>
          ) : null}
          <input
            ref={inputRef}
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
        {error ? (
          <p
            role="alert"
            className="absolute left-0 top-full z-10 mt-1 w-48 rounded bg-white p-1 text-[10px] text-red-700 shadow-sm"
          >
            Could not prepare poster: {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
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
        className={`relative flex min-h-32 items-center justify-center overflow-hidden rounded-xl border border-dashed transition ${
          dragOver
            ? "border-amber-400 bg-amber-50/70"
            : "border-stone-200 bg-stone-50/60"
        }`}
      >
        {previewSource ? (
          <div className="relative aspect-[2/3] w-28 overflow-hidden rounded-lg">
            <Image
              src={previewSource}
              alt="Movie poster preview"
              fill
              unoptimized
              sizes="112px"
              className="object-cover"
            />
            <button
              type="button"
              onClick={removePoster}
              aria-label="Remove poster"
              className="absolute right-1 top-1 z-10 rounded-full border border-stone-200 bg-white/95 p-1 text-stone-600 shadow-sm hover:text-red-700"
            >
              <Trash2 className="size-3" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={processing}
            className="flex min-h-32 w-full flex-col items-center justify-center gap-2 px-3 text-xs text-stone-500 hover:bg-white/60 disabled:opacity-50"
          >
            <ImagePlus className="size-5" aria-hidden />
            <span>
              {processing ? "Preparing poster…" : "Drop · paste · browse"}
            </span>
          </button>
        )}
        {previewSource ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={processing}
            className="absolute bottom-1 left-1 rounded-md bg-white/95 px-2 py-1 text-[10px] font-medium text-stone-600 shadow-sm hover:text-stone-900 disabled:opacity-50"
          >
            Change
          </button>
        ) : null}
        <input
          ref={inputRef}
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
      {error ? (
        <p role="alert" className="text-xs text-red-700">
          Could not prepare poster: {error}
        </p>
      ) : listenForPaste ? (
        <p className="text-[10px] text-stone-500">
          Paste with ⌘V / Ctrl+V
        </p>
      ) : null}
    </div>
  );
}

function MovieEditPanel({
  movie,
  onClose,
  onSave,
  onDelete,
}: {
  movie: DecemberMagicMovieRow;
  onClose: () => void;
  onSave: (
    movieId: string,
    title: string,
    note: string,
    posterUrl: string | null,
    posterFile: File | null,
  ) => Promise<boolean>;
  onDelete: (movie: DecemberMagicMovieRow) => Promise<boolean>;
}) {
  const [title, setTitle] = useState(movie.title);
  const [note, setNote] = useState(movie.note ?? "");
  const [posterUrl, setPosterUrl] = useState(movie.poster_url);
  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [posterProcessing, setPosterProcessing] = useState(false);
  const [saving, setSaving] = useState(false);

  async function saveMovie(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || posterProcessing) return;
    setSaving(true);
    const saved = await onSave(
      movie.id,
      title,
      note,
      posterUrl,
      posterFile,
    );
    setSaving(false);
    if (saved) onClose();
  }

  async function deleteMovie() {
    if (saving || posterProcessing) return;
    setSaving(true);
    const deleted = await onDelete(movie);
    setSaving(false);
    if (deleted) onClose();
  }

  return (
    <form
      onSubmit={(event) => void saveMovie(event)}
      className="mt-4 space-y-3 rounded-xl border border-stone-200 bg-[#FAF8F5] p-3"
    >
      <div className="flex items-center justify-between">
        <p className="font-serif text-base font-medium text-stone-900">
          Edit movie
        </p>
        <button
          type="button"
          onClick={onClose}
          disabled={saving || posterProcessing}
          aria-label="Close movie editor"
          className="rounded-md px-2 py-1 text-xs text-stone-500 hover:bg-white disabled:opacity-50"
        >
          Close
        </button>
      </div>
      <label className="block">
        <span className="sr-only">Movie title</span>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
          className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-800 focus:border-stone-400 focus:outline-none"
        />
      </label>
      <label className="block">
        <span className="sr-only">Note or platform</span>
        <input
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Note / platform"
          className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-700 placeholder:text-stone-400 focus:border-stone-400 focus:outline-none"
        />
      </label>
      <MoviePosterPicker
        posterUrl={posterUrl}
        posterFile={posterFile}
        onFileChange={setPosterFile}
        onRemovePoster={() => setPosterUrl(null)}
        onProcessingChange={setPosterProcessing}
        listenForPaste
      />
      <div className="flex items-center justify-between border-t border-stone-200 pt-2">
        <button
          type="button"
          disabled={saving}
          onClick={() => void deleteMovie()}
          className="rounded-lg px-2 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
        >
          Delete movie
        </button>
        <button
          type="submit"
          disabled={saving || posterProcessing || !title.trim()}
          className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-700 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

export function ChristmasMoviesSidebar({
  movies,
  onAddMovie,
  onUpdateMovie,
  onToggleWatched,
  onDeleteMovie,
}: {
  movies: DecemberMagicMovieRow[];
  onAddMovie: (
    title: string,
    note: string,
    posterFile: File | null,
  ) => Promise<boolean>;
  onUpdateMovie: (
    movieId: string,
    title: string,
    note: string,
    posterUrl: string | null,
    posterFile: File | null,
  ) => Promise<boolean>;
  onToggleWatched: (movie: DecemberMagicMovieRow) => void;
  onDeleteMovie: (movie: DecemberMagicMovieRow) => Promise<boolean>;
}) {
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [posterProcessing, setPosterProcessing] = useState(false);
  const [tonightsPickId, setTonightsPickId] = useState<string | null>(null);
  const [editingMovieId, setEditingMovieId] = useState<string | null>(null);

  const watchedCount = movies.filter((movie) => movie.is_watched).length;
  const sortedMovies = [...movies].sort(
    (a, b) =>
      Number(a.is_watched) - Number(b.is_watched) ||
      b.created_at.localeCompare(a.created_at),
  );
  const hasUnwatchedMovies = movies.some((movie) => !movie.is_watched);
  const editingMovie = movies.find((movie) => movie.id === editingMovieId);

  async function handleAddMovie(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || posterProcessing) return;
    const added = await onAddMovie(title, note, posterFile);
    if (!added) return;
    setTitle("");
    setNote("");
    setPosterFile(null);
    setNoteOpen(false);
  }

  function chooseTonightPick() {
    const unwatchedMovies = movies.filter((movie) => !movie.is_watched);
    if (!unwatchedMovies.length) return;
    const picked =
      unwatchedMovies[Math.floor(Math.random() * unwatchedMovies.length)];
    setTonightsPickId(picked.id);
  }

  return (
    <aside
      aria-labelledby="christmas-movies-heading"
      className="rounded-2xl border border-stone-200/90 bg-white/90 p-4 shadow-xs"
    >
      <header>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="christmas-movies-heading"
              className="font-serif text-lg font-medium tracking-tight text-stone-900"
            >
              Christmas Movies
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              Cozy December watchlist
            </p>
          </div>
          <span
            aria-label={`${watchedCount} of ${movies.length} watched`}
            className="shrink-0 rounded-full border border-stone-200 bg-stone-50 px-2 py-1 font-mono text-[9px] tabular-nums text-stone-600"
          >
            {watchedCount} / {movies.length}
          </span>
        </div>
        <button
          type="button"
          disabled={!hasUnwatchedMovies}
          onClick={chooseTonightPick}
          className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-medium text-stone-600 transition hover:border-amber-200 hover:bg-amber-50/70 hover:text-stone-900 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Shuffle className="size-3.5" aria-hidden />
          Tonight&apos;s Pick
        </button>
      </header>

      <form onSubmit={(event) => void handleAddMovie(event)} className="mt-3">
        <div className="flex gap-2">
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Add a holiday movie..."
            aria-label="Holiday movie title"
            className="h-8 min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-2.5 text-xs text-stone-800 placeholder:text-stone-400 focus:border-stone-400 focus:outline-none"
          />
          <MoviePosterPicker
            posterUrl={null}
            posterFile={posterFile}
            onFileChange={setPosterFile}
            onRemovePoster={() => setPosterFile(null)}
            onProcessingChange={setPosterProcessing}
            compact
          />
          <button
            type="submit"
            disabled={!title.trim() || posterProcessing}
            className="h-8 rounded-lg bg-stone-900 px-2.5 text-xs font-medium text-white transition hover:bg-stone-700 disabled:opacity-40"
          >
            Add
          </button>
        </div>
      </form>
      <button
        type="button"
        onClick={() => setNoteOpen((open) => !open)}
        className="mt-2 text-xs font-medium text-stone-500 transition hover:text-stone-800"
      >
        {noteOpen ? "− Hide note" : "+ Note / platform"}
      </button>
      {noteOpen ? (
        <label className="mt-2 block">
          <span className="sr-only">Movie note or platform</span>
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Netflix, hot cocoa night, rewatch..."
            className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-700 placeholder:text-stone-400 focus:border-stone-400 focus:outline-none"
          />
        </label>
      ) : null}

      {sortedMovies.length ? (
        <div className="mt-4 grid grid-cols-2 gap-2">
          {sortedMovies.map((movie) => {
            const isTonightPick =
              movie.id === tonightsPickId && !movie.is_watched;
            return (
              <article
                key={movie.id}
                className={`group relative aspect-[2/3] cursor-pointer overflow-hidden rounded-xl border border-stone-200 bg-stone-100 transition ${
                  movie.is_watched ? "opacity-60" : ""
                } ${
                  isTonightPick
                    ? "ring-2 ring-amber-400/70 bg-amber-50/40"
                    : ""
                }`}
              >
                {movie.poster_url ? (
                  <>
                    <Image
                      src={movie.poster_url}
                      alt={movie.title}
                      fill
                      loading="lazy"
                      unoptimized
                      sizes="(max-width: 1024px) 40vw, 160px"
                      className="h-full w-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent px-2.5 pb-2.5 pt-10">
                      <p className="line-clamp-2 text-xs font-medium text-white">
                        {movie.title}
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="flex h-full flex-col justify-between bg-[#FAF8F5] p-3">
                    <div className="flex flex-1 items-center justify-center">
                      <p className="my-auto line-clamp-4 px-2 text-center font-serif text-xs font-medium leading-snug text-stone-900">
                        {movie.title}
                      </p>
                    </div>
                    {movie.note ? (
                      <p className="line-clamp-2 border-t border-stone-200 pt-2 text-center text-[10px] leading-relaxed text-stone-500">
                        {movie.note}
                      </p>
                    ) : null}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setEditingMovieId(movie.id)}
                  aria-label={`Edit ${movie.title}`}
                  className="absolute inset-0 z-10 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (isTonightPick) setTonightsPickId(null);
                    void onToggleWatched(movie);
                  }}
                  aria-label={
                    movie.is_watched
                      ? `Mark ${movie.title} unwatched`
                      : `Mark ${movie.title} watched`
                  }
                  aria-pressed={movie.is_watched}
                  className={`absolute right-1.5 top-1.5 z-20 flex size-5 items-center justify-center rounded-full border shadow-sm transition ${
                    movie.is_watched
                      ? "border-amber-300 bg-amber-100 text-amber-800"
                      : "border-white/80 bg-white/90 text-transparent hover:text-stone-500"
                  }`}
                >
                  {movie.is_watched ? (
                    <Check className="size-3" aria-hidden />
                  ) : (
                    <Check className="size-3" aria-hidden />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void onDeleteMovie(movie)}
                  aria-label={`Delete ${movie.title}`}
                  className="absolute bottom-2 right-2 z-20 rounded-full border border-white/80 bg-white/90 p-1.5 text-stone-600 shadow-sm opacity-100 transition hover:text-red-700 sm:opacity-0 sm:group-hover:opacity-100"
                >
                  <Trash2 className="size-3" aria-hidden />
                </button>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-stone-200 bg-stone-50/60 px-3 py-5 text-center text-xs leading-relaxed text-stone-500">
          Your cozy watchlist is ready for its first movie.
        </p>
      )}

      {editingMovie ? (
        <MovieEditPanel
          key={editingMovie.id}
          movie={editingMovie}
          onClose={() => setEditingMovieId(null)}
          onSave={onUpdateMovie}
          onDelete={onDeleteMovie}
        />
      ) : null}
    </aside>
  );
}
