"use client";

import imageCompression from "browser-image-compression";
import {
  Disc3,
  ImagePlus,
  LoaderCircle,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import {
  highResolutionArtwork,
  searchItunesAlbumCovers,
  type ItunesAlbumCover,
} from "@/lib/music-lounge/itunes-covers";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  getVinylCoverPublicUrl,
  uploadVinylCover,
  vinylCoverObjectPath,
} from "@/lib/supabase/storage/vinyl-covers";
import type {
  MusicVinyl,
  MusicVinylInput,
  MusicVinylStatus,
} from "@/lib/supabase/types/music-lounge";
import {
  useSaveKeyboardShortcut,
} from "@/lib/ui/use-save-keyboard-shortcut";

const fieldClass =
  "h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm text-zinc-900 placeholder:text-stone-400 outline-none focus:border-amber-700";
const labelClass = "mb-1.5 block text-xs font-medium text-stone-700";

function splitLines(value: string) {
  return [...new Set(value.split(/\r?\n/).map((part) => part.trim()).filter(Boolean))];
}

function TagEditor({
  label,
  values,
  options,
  onChange,
  placeholder,
}: {
  label: string;
  values: string[];
  options: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
}) {
  const [custom, setCustom] = useState("");

  function toggle(value: string) {
    onChange(
      values.some((entry) => entry.toLocaleLowerCase() === value.toLocaleLowerCase())
        ? values.filter((entry) => entry.toLocaleLowerCase() !== value.toLocaleLowerCase())
        : [...values, value],
    );
  }

  function addCustom() {
    const value = custom.trim();
    if (
      value &&
      !values.some((entry) => entry.toLocaleLowerCase() === value.toLocaleLowerCase())
    ) {
      onChange([...values, value]);
    }
    setCustom("");
  }

  return (
    <fieldset>
      <legend className="mb-2 text-xs font-medium text-stone-700">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => toggle(option)}
            aria-pressed={values.some((entry) => entry.toLocaleLowerCase() === option.toLocaleLowerCase())}
            className={`rounded-full border px-2.5 py-1 text-[10px] transition ${
              values.some((entry) => entry.toLocaleLowerCase() === option.toLocaleLowerCase())
                ? "border-amber-800 bg-amber-800 text-white"
                : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
            }`}
          >
            {option}
          </button>
        ))}
        {values.filter((value) => !options.some((option) => option.toLocaleLowerCase() === value.toLocaleLowerCase())).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => toggle(value)}
            aria-pressed="true"
            className="rounded-full border border-amber-800 bg-amber-800 px-2.5 py-1 text-[10px] text-white"
          >
            {value} ×
          </button>
        ))}
      </div>
      <div
        className="mt-2 flex gap-2"
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            addCustom();
          }
        }}
      >
        <input
          value={custom}
          onChange={(event) => setCustom(event.target.value)}
          placeholder={placeholder}
          className={`${fieldClass} h-9 text-xs`}
        />
        <button
          type="button"
          onClick={addCustom}
          disabled={!custom.trim()}
          className="shrink-0 rounded-lg border border-stone-200 px-3 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-40"
        >
          Add
        </button>
      </div>
    </fieldset>
  );
}

export function MusicVinylModal({
  record,
  onClose,
  onSave,
}: {
  record: MusicVinyl | null;
  onClose: () => void;
  onSave: (input: MusicVinylInput, id?: string) => Promise<void>;
}) {
  const supabase = useMemo(() => createBrowserClientInstance(), []);
  const titleRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<string | null>(null);
  const [title, setTitle] = useState(record?.title ?? "");
  const [artist, setArtist] = useState(record?.artist ?? "");
  const [status, setStatus] = useState<MusicVinylStatus>(record?.status ?? "owned");
  const [coverUrl, setCoverUrl] = useState(record?.cover_url ?? "");
  const [pendingCover, setPendingCover] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [releaseYear, setReleaseYear] = useState(
    record?.release_year == null ? "" : String(record.release_year),
  );
  const [genre, setGenre] = useState(record?.genre ?? "");
  const [styles, setStyles] = useState(record?.styles ?? []);
  const [masterCode, setMasterCode] = useState(record?.master_release_code ?? "");
  const [barcode, setBarcode] = useState(record?.barcode ?? "");
  const [purchaseDate, setPurchaseDate] = useState(record?.purchase_date ?? "");
  const [pressingColor, setPressingColor] = useState(record?.pressing_color ?? "");
  const [rpm, setRpm] = useState(record?.rpm == null ? "" : String(record.rpm));
  const [condition, setCondition] = useState(record?.condition ?? "");
  const [tracks, setTracks] = useState(record?.tracks.join("\n") ?? "");
  const [favoriteTracks, setFavoriteTracks] = useState(record?.favorite_tracks.join("\n") ?? "");
  const [listeningNotes, setListeningNotes] = useState(record?.listening_notes ?? "");
  const [moods, setMoods] = useState(record?.moods ?? []);
  const [coverResults, setCoverResults] = useState<ItunesAlbumCover[]>([]);
  const [searching, setSearching] = useState(false);
  const [processingImage, setProcessingImage] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    titleRef.current?.focus();
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  const applyCoverFile = useCallback(async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/") && !/\.(heic|heif|jpg|jpeg|png|webp)$/i.test(file.name)) {
      setError("Choose an image file for the album cover.");
      return;
    }
    setError("");
    setProcessingImage(true);
    try {
      let sourceFile = file;
      if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) {
        const { heicTo } = await import("heic-to");
        const jpeg = await heicTo({
          blob: file,
          type: "image/jpeg",
          quality: 0.9,
        });
        sourceFile = new File(
          [jpeg],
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
      const webp = new File(
        [compressed],
        `vinyl-cover-${crypto.randomUUID()}.webp`,
        { type: "image/webp" },
      );
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      const nextPreview = URL.createObjectURL(webp);
      previewRef.current = nextPreview;
      setPreviewUrl(nextPreview);
      setPendingCover(webp);
      setCoverUrl("");
    } catch (imageError) {
      setError(`Could not prepare ${file.name}: ${formatSupabaseError(imageError)}`);
    } finally {
      setProcessingImage(false);
    }
  }, []);

  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const image = Array.from(event.clipboardData?.items ?? [])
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

  function removeCover() {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setPreviewUrl(null);
    setPendingCover(null);
    setCoverUrl("");
  }

  async function findAlbumCovers() {
    if (!title.trim() || !artist.trim()) {
      setError("Enter an album title and artist before searching for cover art.");
      return;
    }
    setSearching(true);
    setError("");
    setCoverResults([]);
    try {
      const results = await searchItunesAlbumCovers(artist, title, 8);
      setCoverResults(results);
      if (!results.length) setError("No matching covers found. Try another search or upload one.");
    } catch (searchError) {
      setError(formatSupabaseError(searchError));
    } finally {
      setSearching(false);
    }
  }

  function selectItunesCover(result: ItunesAlbumCover) {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setPreviewUrl(null);
    setPendingCover(null);
    setCoverUrl(highResolutionArtwork(result.artworkUrl100));
    if (!releaseYear && result.releaseDate) {
      const year = new Date(result.releaseDate).getFullYear();
      if (Number.isInteger(year) && year > 0) setReleaseYear(String(year));
    }
    if (!genre && result.primaryGenreName) setGenre(result.primaryGenreName);
  }

  async function save(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (saving) return;
    if (processingImage) {
      setError("Wait for the cover image to finish preparing.");
      return;
    }
    if (!title.trim() || !artist.trim()) {
      setError("Album title and artist are required.");
      return;
    }
    const parsedYear = releaseYear.trim() ? Number(releaseYear) : null;
    if (parsedYear !== null && (!Number.isInteger(parsedYear) || parsedYear < 1 || parsedYear > 9999)) {
      setError("Enter a valid release year.");
      return;
    }
    const parsedRpm = rpm ? Number(rpm) : null;
    if (parsedRpm !== null && ![33, 45, 78].includes(parsedRpm)) {
      setError("RPM must be 33, 45, or 78.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      let resolvedCoverUrl = coverUrl.trim() || null;
      if (pendingCover) {
        const { data: auth, error: authError } = await supabase.auth.getUser();
        if (authError || !auth.user) {
          throw new Error(formatSupabaseError(authError ?? "Not signed in."));
        }
        const path = vinylCoverObjectPath(auth.user.id, crypto.randomUUID());
        const upload = await uploadVinylCover(supabase, path, pendingCover);
        if (upload.error) throw upload.error;
        resolvedCoverUrl = getVinylCoverPublicUrl(supabase, path);
      }
      await onSave(
        {
          title,
          artist,
          status,
          cover_url: resolvedCoverUrl,
          release_year: parsedYear,
          genre,
          styles,
          master_release_code: masterCode,
          barcode,
          purchase_date: purchaseDate,
          pressing_color: pressingColor,
          rpm: parsedRpm,
          condition,
          tracks: splitLines(tracks),
          favorite_tracks: splitLines(favoriteTracks),
          listening_notes: listeningNotes,
          moods,
        },
        record?.id,
      );
    } catch (saveError) {
      setError(formatSupabaseError(saveError));
      setSaving(false);
    }
  }

  useSaveKeyboardShortcut(true, saving || processingImage || searching, () => {
    void save();
  });

  const activePreview = previewUrl || coverUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="music-vinyl-heading"
        className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-t-3xl border border-stone-200 bg-[#FCFBF9] shadow-2xl sm:rounded-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-stone-200/90 px-5 py-4 sm:px-7">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-amber-100 text-amber-900">
              <Disc3 className="size-5" aria-hidden />
            </span>
            <div>
              <p className="font-mono text-[9px] tracking-[0.18em] text-stone-500 uppercase">
                Sleeve archive
              </p>
              <h2 id="music-vinyl-heading" className="font-serif text-2xl text-zinc-900">
                {record ? "Edit Record" : "Add a Record"}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close record editor"
            className="rounded-full p-2 text-stone-500 hover:bg-white disabled:opacity-40"
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>

        <form
          onSubmit={(event) => void save(event)}
          className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7"
        >
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <label>
                <span className={labelClass}>Album Title *</span>
                <input
                  ref={titleRef}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  required
                  className={fieldClass}
                  placeholder="Blue"
                  autoComplete="off"
                />
              </label>
              <label>
                <span className={labelClass}>Artist *</span>
                <input
                  value={artist}
                  onChange={(event) => setArtist(event.target.value)}
                  required
                  className={fieldClass}
                  placeholder="Joni Mitchell"
                  autoComplete="off"
                />
              </label>
              <button
                type="button"
                onClick={() => void findAlbumCovers()}
                disabled={searching || !title.trim() || !artist.trim()}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 text-xs font-medium text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
              >
                {searching ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : <Search className="size-3.5" aria-hidden />}
                Find Album Cover
              </button>
            </div>

            <fieldset>
              <legend className={labelClass}>Shelf Status</legend>
              <div className="flex w-fit gap-1 rounded-full bg-stone-100 p-1">
                {([
                  ["owned", "Owned"],
                  ["wishlist", "Wishlist"],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setStatus(value)}
                    aria-pressed={status === value}
                    className={`rounded-full px-4 py-2 text-xs font-medium transition ${
                      status === value
                        ? "bg-white text-zinc-900 shadow-xs"
                        : "text-stone-500 hover:text-stone-800"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-[150px_1fr]">
              <div>
                <span className={labelClass}>Album Cover</span>
                <div
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragOver(false);
                    void applyCoverFile(event.dataTransfer.files[0]);
                  }}
                  className={`relative aspect-square overflow-hidden rounded-xl border border-dashed transition ${
                    dragOver ? "border-amber-700 bg-amber-50" : "border-stone-300 bg-white"
                  }`}
                >
                  {activePreview ? (
                    <>
                      <img src={activePreview} alt="Selected album cover preview" className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={removeCover}
                        aria-label="Remove album cover"
                        className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-white/95 text-stone-600 shadow-sm hover:text-rose-700"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="flex h-full w-full flex-col items-center justify-center gap-2 px-3 text-center text-stone-500"
                    >
                      {processingImage ? (
                        <LoaderCircle className="size-5 animate-spin" aria-hidden />
                      ) : (
                        <ImagePlus className="size-5" aria-hidden />
                      )}
                      <span className="text-[10px] leading-relaxed">
                        Upload, drop, or paste cover art
                      </span>
                    </button>
                  )}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*,.heic,.heif"
                    className="sr-only"
                    onChange={(event) => {
                      void applyCoverFile(event.target.files?.[0]);
                      event.target.value = "";
                    }}
                  />
                </div>
                <p className="mt-1 text-[9px] text-stone-400">HEIC supported · ⌘/Ctrl + V</p>
              </div>
              <div className="min-w-0">
                {coverResults.length ? (
                  <div>
                    <p className={`${labelClass} mb-2`}>Choose a matching edition</p>
                    <div className="flex gap-2 overflow-x-auto pb-2">
                      {coverResults.map((result, index) => (
                        <button
                          key={`${result.artworkUrl100}-${index}`}
                          type="button"
                          onClick={() => selectItunesCover(result)}
                          title={`${result.collectionName} · ${result.artistName}`}
                          className={`w-20 shrink-0 overflow-hidden rounded-lg border text-left transition hover:border-amber-700 ${
                            coverUrl === result.artworkUrl100 ? "border-amber-700 ring-2 ring-amber-200" : "border-stone-200"
                          }`}
                        >
                          <img
                            src={result.artworkUrl100}
                            alt={`${result.collectionName} cover`}
                            loading="lazy"
                            className="aspect-square w-full object-cover"
                          />
                          <span className="block truncate px-1.5 py-1 text-[8px] text-stone-600">
                            {result.collectionName}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex h-full min-h-24 items-center justify-center rounded-xl border border-stone-100 bg-white/60 px-4 text-center text-[11px] leading-relaxed text-stone-500">
                    Search the iTunes album catalog or add your own sleeve image. You can paste an image with ⌘/Ctrl + V.
                  </div>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                <span className={labelClass}>Release Year</span>
                <input
                  type="number"
                  min="1"
                  max="9999"
                  value={releaseYear}
                  onChange={(event) => setReleaseYear(event.target.value)}
                  className={fieldClass}
                  placeholder="1971"
                />
              </label>
              <label>
                <span className={labelClass}>Genre</span>
                <input
                  value={genre}
                  onChange={(event) => setGenre(event.target.value)}
                  className={fieldClass}
                  placeholder="Folk"
                />
              </label>
            </div>

            <TagEditor
              label="Style(s)"
              values={styles}
              options={["Alternative", "Ambient", "Blues", "Folk", "Funk", "Hip-Hop", "Indie", "Jazz", "Pop", "Rock", "Soul", "Synth-pop"]}
              onChange={setStyles}
              placeholder="Add a style and press Enter"
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                <span className={labelClass}>Master Release Code</span>
                <input value={masterCode} onChange={(event) => setMasterCode(event.target.value)} className={fieldClass} placeholder="[m447254]" />
              </label>
              <label>
                <span className={labelClass}>Barcode</span>
                <input value={barcode} onChange={(event) => setBarcode(event.target.value)} className={fieldClass} placeholder="Barcode digits" inputMode="numeric" />
              </label>
              <label>
                <span className={labelClass}>Purchase Date</span>
                <input value={purchaseDate} onChange={(event) => setPurchaseDate(event.target.value)} className={fieldClass} placeholder="YYYY-MM-DD or a note" />
              </label>
              <label>
                <span className={labelClass}>Pressing Color</span>
                <input value={pressingColor} onChange={(event) => setPressingColor(event.target.value)} className={fieldClass} placeholder="Classic black, translucent red…" />
              </label>
              <label>
                <span className={labelClass}>RPM</span>
                <select value={rpm} onChange={(event) => setRpm(event.target.value)} className={fieldClass}>
                  <option value="">Not noted</option>
                  <option value="33">33⅓ RPM</option>
                  <option value="45">45 RPM</option>
                  <option value="78">78 RPM</option>
                </select>
              </label>
              <label>
                <span className={labelClass}>Condition</span>
                <select value={condition} onChange={(event) => setCondition(event.target.value)} className={fieldClass}>
                  <option value="">Not noted</option>
                  <option>Mint</option>
                  <option>Near Mint</option>
                  <option>Very Good Plus</option>
                  <option>Very Good</option>
                  <option>Good</option>
                  <option>Fair</option>
                </select>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                <span className={labelClass}>Tracks</span>
                <textarea
                  value={tracks}
                  onChange={(event) => setTracks(event.target.value)}
                  rows={4}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-xs leading-relaxed text-zinc-900 outline-none placeholder:text-stone-400 focus:border-amber-700"
                  placeholder={"Track one\nTrack two"}
                />
                <span className="mt-1 block text-[9px] text-stone-400">One track per line</span>
              </label>
              <label>
                <span className={labelClass}>Favorite Tracks</span>
                <textarea
                  value={favoriteTracks}
                  onChange={(event) => setFavoriteTracks(event.target.value)}
                  rows={4}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-xs leading-relaxed text-zinc-900 outline-none placeholder:text-stone-400 focus:border-amber-700"
                  placeholder={"A Case of You\nRiver"}
                />
                <span className="mt-1 block text-[9px] text-stone-400">One track per line</span>
              </label>
            </div>

            <TagEditor
              label="Moods"
              values={moods}
              options={["Reflective", "Dreamy", "Cozy", "Upbeat", "Melancholy", "Focus", "Nostalgic", "Sunday Morning"]}
              onChange={setMoods}
              placeholder="Add a mood and press Enter"
            />

            <label className="block">
              <span className={labelClass}>Listening Notes</span>
              <textarea
                value={listeningNotes}
                onChange={(event) => setListeningNotes(event.target.value)}
                rows={4}
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm leading-relaxed text-zinc-900 outline-none placeholder:text-stone-400 focus:border-amber-700"
                placeholder="Where you found it, how it sounds, or a favorite memory…"
              />
            </label>

            {error ? (
              <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-relaxed text-rose-800">
                {error}
              </p>
            ) : null}
          </div>
        </form>

        <footer className="flex justify-end gap-2 border-t border-stone-200/90 px-5 py-4 sm:px-7">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-full px-4 py-2 text-xs font-medium text-stone-600 hover:bg-white disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving || processingImage || searching}
            className="rounded-full bg-amber-800 px-5 py-2 text-xs font-medium text-white transition hover:bg-amber-900 disabled:cursor-not-allowed disabled:bg-stone-300"
          >
            {saving ? "Saving…" : record ? "Save Record" : "Add to Shelf"}
          </button>
        </footer>
      </section>
    </div>
  );
}
