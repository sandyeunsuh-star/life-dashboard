"use client";

import {
  Disc3,
  FileSpreadsheet,
  Headphones,
  Music2,
  Plus,
  Search,
  Shuffle,
  Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";

import { ImportVinylsModal } from "@/app/music-lounge/import-vinyls-modal";
import { MusicVinylModal } from "@/app/music-lounge/music-vinyl-modal";
import { fetchItunesAlbumCover } from "@/lib/music-lounge/itunes-covers";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  importMusicVinyls,
  saveMusicVinyl,
  setMusicVinylSpinning,
  takeOffMusicTurntable,
  updateMusicVinylCover,
  updateMusicVinylStatus,
} from "@/lib/supabase/queries/music-lounge";
import type {
  MusicLoungeSnapshot,
  MusicVinyl,
  MusicVinylCsvRow,
  MusicVinylInput,
} from "@/lib/supabase/types/music-lounge";

type Segment = "all" | "owned" | "wishlist";
type SortMode =
  | "recent"
  | "purchase"
  | "year"
  | "spins"
  | "artist"
  | "album";

const buttonClass =
  "inline-flex items-center justify-center gap-2 rounded-full border border-stone-200 px-4 py-2 text-xs font-medium text-stone-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50";

function unique(values: (string | null | undefined)[]) {
  return [...new Set(values.map((value) => value?.trim()).filter((value): value is string => Boolean(value)))]
    .sort((a, b) => a.localeCompare(b));
}

function shortDate(value: string | null) {
  if (!value) return null;
  const parsed = new Date(`${value.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

function recordMatchesSearch(record: MusicVinyl, search: string) {
  if (!search) return true;
  const haystack = [
    record.title,
    record.artist,
    record.genre,
    ...record.styles,
    record.master_release_code,
    record.barcode,
    ...record.tracks,
    ...record.favorite_tracks,
  ]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase();
  return haystack.includes(search.toLocaleLowerCase());
}

function SleeveFallback({ record }: { record: MusicVinyl }) {
  return (
    <div className="flex aspect-square flex-col justify-between bg-gradient-to-br from-[#E8D8C6] via-[#D7C2AA] to-[#B98D68] p-4 text-[#513A2B]">
      <div className="flex items-center justify-between font-mono text-[9px] tracking-[0.18em] uppercase">
        <span>Analog archive</span>
        <Disc3 className="size-4" aria-hidden />
      </div>
      <div className="relative z-10">
        <p className="font-serif text-xl leading-tight sm:text-2xl">{record.title}</p>
        <p className="mt-1 text-[11px] tracking-wide">{record.artist}</p>
      </div>
      <div className="h-px bg-[#513A2B]/30" />
    </div>
  );
}

function VinylCard({
  record,
  busy,
  onEdit,
  onSetStatus,
  onPutOnTurntable,
}: {
  record: MusicVinyl;
  busy: boolean;
  onEdit: () => void;
  onSetStatus: () => void;
  onPutOnTurntable: () => void;
}) {
  return (
    <article className="group overflow-hidden rounded-2xl border border-stone-200/90 bg-[#FCFBF9] shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-square overflow-hidden bg-stone-100">
        <div
          aria-hidden
          className="absolute right-[-17%] top-1/2 z-0 aspect-square w-[82%] -translate-y-1/2 rounded-full border-[5px] border-stone-700 bg-[repeating-radial-gradient(circle,#34312f_0px,#34312f_2px,#4b4642_3px,#34312f_5px)] shadow-xl opacity-0 transition duration-300 group-hover:right-[-8%] group-hover:opacity-100"
        >
          <span className="absolute inset-[42%] rounded-full border border-amber-900/30 bg-[#B45309]" />
        </div>
        <div className="relative z-10 h-full w-full transition duration-300 group-hover:-translate-x-3">
          {record.cover_url ? (
            <img
              src={record.cover_url}
              alt={`${record.title} by ${record.artist}`}
              loading="lazy"
              className="h-full w-full object-cover shadow-md"
            />
          ) : (
            <SleeveFallback record={record} />
          )}
        </div>
        <button
          type="button"
          onClick={onSetStatus}
          disabled={busy}
          aria-label={`Mark ${record.title} as ${record.status === "owned" ? "wishlist" : "owned"}`}
          className={`absolute left-2.5 top-2.5 z-20 rounded-full px-2.5 py-1 text-[10px] font-medium shadow-sm ${
            record.status === "owned"
              ? "bg-[#FCFBF9]/95 text-emerald-900"
              : "bg-stone-900/80 text-white"
          }`}
        >
          {record.status === "owned" ? "Owned" : "Wishlist"}
        </button>
        {record.is_spinning ? (
          <span className="absolute right-2.5 top-2.5 z-20 inline-flex items-center gap-1 rounded-full bg-amber-800 px-2.5 py-1 text-[10px] font-medium text-white shadow-sm">
            <Disc3 className="size-3" aria-hidden />
            Spinning
          </span>
        ) : null}
      </div>

      <div className="space-y-3 p-3.5">
        <div className="min-w-0">
          <h3 className="truncate font-serif text-lg leading-tight text-zinc-900">
            {record.title}
          </h3>
          <p className="mt-0.5 truncate text-xs text-stone-600">{record.artist}</p>
          <p className="mt-1.5 truncate text-[10px] tracking-wide text-stone-500">
            {[record.release_year, record.genre, ...record.styles.slice(0, 1)]
              .filter(Boolean)
              .join(" · ") || "A new page in the archive"}
          </p>
        </div>
        <div className="flex min-h-5 flex-wrap items-center gap-1.5">
          {record.pressing_color ? (
            <span className="rounded-full bg-amber-50 px-2 py-1 text-[9px] text-amber-900">
              {record.pressing_color}
            </span>
          ) : null}
          {shortDate(record.purchase_date) ? (
            <span className="rounded-full bg-stone-100 px-2 py-1 text-[9px] text-stone-600">
              {shortDate(record.purchase_date)}
            </span>
          ) : null}
          {record.spin_count > 0 ? (
            <span className="rounded-full bg-[#F3E8DC] px-2 py-1 text-[9px] text-amber-900">
              Spun {record.spin_count}×
            </span>
          ) : null}
        </div>
        <div className="flex gap-2 border-t border-stone-100 pt-2.5">
          <button
            type="button"
            onClick={onPutOnTurntable}
            disabled={busy || record.status !== "owned" || record.is_spinning}
            className="flex-1 rounded-full bg-amber-800 px-2.5 py-2 text-[10px] font-medium text-white transition hover:bg-amber-900 disabled:cursor-not-allowed disabled:bg-stone-300"
          >
            {record.is_spinning ? "On Turntable" : "Put on Turntable"}
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="rounded-full border border-stone-200 px-3 py-2 text-[10px] font-medium text-stone-600 transition hover:bg-white"
          >
            Edit
          </button>
        </div>
      </div>
    </article>
  );
}

export function MusicLoungeDashboard({
  initial,
}: {
  initial: MusicLoungeSnapshot;
}) {
  const supabase = useMemo(() => createBrowserClientInstance(), []);
  const [records, setRecords] = useState(initial.records);
  const [segment, setSegment] = useState<Segment>("all");
  const [search, setSearch] = useState("");
  const [genreFilter, setGenreFilter] = useState("");
  const [moodFilter, setMoodFilter] = useState("");
  const [sort, setSort] = useState<SortMode>("recent");
  const [editing, setEditing] = useState<MusicVinyl | null | undefined>(undefined);
  const [importOpen, setImportOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [spinningRandom, setSpinningRandom] = useState(false);
  const [notice, setNotice] = useState("");
  const [coverProgress, setCoverProgress] = useState<{ done: number; total: number } | null>(null);

  const ownedCount = records.filter((record) => record.status === "owned").length;
  const wishlistCount = records.length - ownedCount;
  const genres = useMemo(() => unique(records.map((record) => record.genre)), [records]);
  const moods = useMemo(() => unique(records.flatMap((record) => record.moods)), [records]);
  const missingCoverCount = records.filter((record) => !record.cover_url).length;
  const nowSpinning = records.find((record) => record.is_spinning) ?? null;

  const visibleRecords = useMemo(() => {
    const filtered = records.filter((record) => {
      if (segment !== "all" && record.status !== segment) return false;
      if (!recordMatchesSearch(record, search.trim())) return false;
      if (genreFilter && record.genre !== genreFilter) return false;
      if (moodFilter && !record.moods.includes(moodFilter)) return false;
      return true;
    });
    const sorted = [...filtered];
    sorted.sort((a, b) => {
      switch (sort) {
        case "purchase":
          return (b.purchase_date ?? "").localeCompare(a.purchase_date ?? "");
        case "year":
          return (b.release_year ?? 0) - (a.release_year ?? 0);
        case "spins":
          return b.spin_count - a.spin_count;
        case "artist":
          return a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title);
        case "album":
          return a.title.localeCompare(b.title);
        default:
          return b.created_at.localeCompare(a.created_at);
      }
    });
    return sorted;
  }, [records, segment, search, genreFilter, moodFilter, sort]);

  function applyRecord(updated: MusicVinyl) {
    setRecords((current) => {
      const exists = current.some((record) => record.id === updated.id);
      const next = exists
        ? current.map((record) =>
            record.id === updated.id
              ? updated
              : updated.is_spinning && record.is_spinning
                ? { ...record, is_spinning: false }
                : record,
          )
        : [updated, ...current];
      return next.sort((a, b) => b.created_at.localeCompare(a.created_at));
    });
  }

  async function saveRecord(input: MusicVinylInput, id?: string) {
    const result = await saveMusicVinyl(supabase, input, id);
    if (result.error || !result.data) {
      throw new Error(formatSupabaseError(result.error ?? "Could not save this record."));
    }
    applyRecord(result.data);
    setEditing(undefined);
    setNotice(`${result.data.title} saved to the archive.`);
  }

  async function changeStatus(record: MusicVinyl) {
    setBusyId(record.id);
    setNotice("");
    try {
      const result = await updateMusicVinylStatus(
        supabase,
        record.id,
        record.status === "owned" ? "wishlist" : "owned",
      );
      if (result.error || !result.data) {
        throw new Error(formatSupabaseError(result.error ?? "Could not update this record."));
      }
      applyRecord(result.data);
    } catch (error) {
      setNotice(formatSupabaseError(error));
    } finally {
      setBusyId(null);
    }
  }

  async function putOnTurntable(record: MusicVinyl, incrementSpin = false) {
    setBusyId(record.id);
    setNotice("");
    try {
      const result = await setMusicVinylSpinning(supabase, record.id, incrementSpin);
      if (result.error || !result.data) {
        throw new Error(formatSupabaseError(result.error ?? "Could not spin this record."));
      }
      applyRecord(result.data);
      if (incrementSpin) setNotice(`Logged another spin of ${result.data.title}.`);
    } catch (error) {
      setNotice(formatSupabaseError(error));
    } finally {
      setBusyId(null);
    }
  }

  async function takeOffTurntable(record: MusicVinyl) {
    setBusyId(record.id);
    setNotice("");
    try {
      const result = await takeOffMusicTurntable(supabase, record.id);
      if (result.error || !result.data) {
        throw new Error(formatSupabaseError(result.error ?? "Could not take this record off."));
      }
      applyRecord(result.data);
    } catch (error) {
      setNotice(formatSupabaseError(error));
    } finally {
      setBusyId(null);
    }
  }

  async function spinRandomRecord() {
    const owned = records.filter((record) => record.status === "owned");
    if (!owned.length) {
      setNotice("Add an owned record before spinning the roulette.");
      return;
    }
    const pick = owned[Math.floor(Math.random() * owned.length)];
    if (!pick) return;
    setSpinningRandom(true);
    setNotice("");
    try {
      const result = await setMusicVinylSpinning(supabase, pick.id, true);
      if (result.error || !result.data) {
        throw new Error(formatSupabaseError(result.error ?? "Could not spin a record."));
      }
      applyRecord(result.data);
      setNotice(`Now spinning: ${result.data.title} · ${result.data.artist}`);
    } catch (error) {
      setNotice(formatSupabaseError(error));
    } finally {
      setSpinningRandom(false);
    }
  }

  async function importRecords(
    rows: MusicVinylCsvRow[],
    autoFetch: boolean,
    onProgress: (done: number, total: number) => void,
  ) {
    let rowsWithCovers = rows;
    let coverFailures = 0;
    if (autoFetch) {
      const enriched = [...rows];
      let nextIndex = 0;
      let completed = 0;
      onProgress(0, rows.length);
      await Promise.all(
        Array.from({ length: Math.min(3, rows.length) }, async () => {
          while (nextIndex < rows.length) {
            const index = nextIndex++;
            const row = rows[index];
            if (!row) continue;
            try {
              const coverUrl = await fetchItunesAlbumCover(row.artist, row.title);
              if (coverUrl) enriched[index] = { ...row, cover_url: coverUrl };
            } catch {
              coverFailures += 1;
            } finally {
              completed += 1;
              onProgress(completed, rows.length);
            }
          }
        }),
      );
      rowsWithCovers = enriched;
    }
    const result = await importMusicVinyls(supabase, rowsWithCovers);
    if (result.error || !result.data) {
      throw new Error(formatSupabaseError(result.error ?? "Could not import records."));
    }
    setRecords((current) => {
      const byId = new Map(current.map((record) => [record.id, record]));
      result.data?.forEach((record) => byId.set(record.id, record));
      return [...byId.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
    });
    setImportOpen(false);
    setNotice(
      `Imported ${result.data.length} ${result.data.length === 1 ? "record" : "records"}${
        coverFailures ? ` · cover lookup failed for ${coverFailures}` : ""
      }.`,
    );
    setCoverProgress(null);
    return result.data.length;
  }

  async function fetchMissingCovers() {
    const missing = records.filter((record) => !record.cover_url);
    if (!missing.length) return;
    setCoverProgress({ done: 0, total: missing.length });
    setNotice("");
    let nextIndex = 0;
    let done = 0;
    let noMatches = 0;
    const errors: string[] = [];
    await Promise.all(
      Array.from({ length: Math.min(3, missing.length) }, async () => {
        while (nextIndex < missing.length) {
          const record = missing[nextIndex++];
          if (!record) continue;
          try {
            const coverUrl = await fetchItunesAlbumCover(record.artist, record.title);
            if (coverUrl) {
              const result = await updateMusicVinylCover(supabase, record.id, coverUrl);
              if (result.error || !result.data) {
                throw new Error(formatSupabaseError(result.error ?? "Could not save cover."));
              }
              applyRecord(result.data);
            } else {
              noMatches += 1;
            }
          } catch (error) {
            errors.push(formatSupabaseError(error));
          } finally {
            done += 1;
            setCoverProgress({ done, total: missing.length });
          }
        }
      }),
    );
    setCoverProgress(null);
    setNotice(
      `Cover lookup complete${noMatches ? ` · ${noMatches} not found` : ""}${
        errors.length ? ` · ${errors.length} failed: ${errors[0]}` : ""
      }.`,
    );
  }

  const tabs: { value: Segment; label: string; count: number }[] = [
    { value: "all", label: "All Records", count: records.length },
    { value: "owned", label: "Owned", count: ownedCount },
    { value: "wishlist", label: "Wishlist", count: wishlistCount },
  ];

  return (
    <main className="min-h-screen bg-[#F7F5F2] px-4 py-8 text-zinc-900 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-7xl">
        <header className="mb-7 flex flex-col gap-5 border-b border-stone-200/90 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 flex items-center gap-2 font-mono text-[10px] tracking-[0.2em] text-amber-800 uppercase">
              <Disc3 className="size-3.5" aria-hidden />
              The listening room
            </p>
            <h1 className="font-serif text-3xl tracking-tight sm:text-4xl">
              The Music Lounge
            </h1>
            <p className="mt-1.5 text-sm text-stone-600">
              Vinyl archive, sleeve notes &amp; turntable queue
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="inline-flex items-center gap-2 rounded-full bg-amber-800 px-4 py-2.5 text-xs font-medium text-white shadow-sm transition hover:bg-amber-900"
            >
              <Plus className="size-3.5" aria-hidden />
              Add Record
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className={buttonClass}
            >
              <FileSpreadsheet className="size-3.5" aria-hidden />
              Import CSV
            </button>
            <button
              type="button"
              onClick={() => void spinRandomRecord()}
              disabled={spinningRandom || !ownedCount}
              className={buttonClass}
            >
              <Shuffle className="size-3.5" aria-hidden />
              {spinningRandom ? "Finding a side…" : "Spin Random Record"}
            </button>
          </div>
        </header>

        {notice ? (
          <div
            role="status"
            className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-950"
          >
            {notice}
          </div>
        ) : null}

        <section
          aria-labelledby="now-spinning-heading"
          className="mb-8 overflow-hidden rounded-3xl border border-stone-200/90 bg-[#FCFBF9] shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-stone-200/80 px-5 py-3.5 sm:px-7">
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-full bg-amber-100 text-amber-900">
                <Disc3 className="size-4" aria-hidden />
              </span>
              <div>
                <p className="font-mono text-[9px] tracking-[0.18em] text-stone-500 uppercase">
                  Turntable
                </p>
                <h2 id="now-spinning-heading" className="font-serif text-lg">
                  Now Spinning
                </h2>
              </div>
            </div>
            {nowSpinning ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 font-mono text-[9px] tracking-wide text-amber-900 uppercase">
                <span className="size-1.5 animate-pulse rounded-full bg-amber-700" />
                On rotation
              </span>
            ) : null}
          </div>

          {nowSpinning ? (
            <div className="grid gap-6 p-5 sm:grid-cols-[minmax(190px,240px)_1fr] sm:items-center sm:p-7">
              <div className="relative mx-auto aspect-square w-full max-w-[240px]">
                <div
                  aria-hidden
                  className="absolute right-[-18px] top-1/2 aspect-square w-[88%] -translate-y-1/2 rounded-full border-[7px] border-stone-700 bg-[repeating-radial-gradient(circle,#34312f_0px,#34312f_2px,#514943_3px,#34312f_5px)] shadow-xl"
                >
                  <span className="absolute inset-[41%] rounded-full border border-amber-900/30 bg-amber-700" />
                </div>
                <div className="absolute inset-y-0 left-0 z-10 aspect-square overflow-hidden rounded-md border border-stone-200 shadow-lg">
                  {nowSpinning.cover_url ? (
                    <img
                      src={nowSpinning.cover_url}
                      alt={`${nowSpinning.title} by ${nowSpinning.artist}`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <SleeveFallback record={nowSpinning} />
                  )}
                </div>
              </div>
              <div className="min-w-0">
                <p className="font-mono text-[10px] tracking-[0.18em] text-amber-800 uppercase">
                  Side A · On the turntable
                </p>
                <h3 className="mt-2 font-serif text-3xl leading-tight text-zinc-900 sm:text-4xl">
                  {nowSpinning.title}
                </h3>
                <p className="mt-1 font-serif text-lg text-stone-600">
                  {nowSpinning.artist}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {[nowSpinning.release_year, nowSpinning.genre, ...nowSpinning.styles]
                    .filter(Boolean)
                    .map((badge) => (
                      <span
                        key={badge}
                        className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[10px] text-stone-600"
                      >
                        {badge}
                      </span>
                    ))}
                  {nowSpinning.pressing_color ? (
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] text-amber-900">
                      {nowSpinning.pressing_color} pressing
                    </span>
                  ) : null}
                </div>
                <div className="mt-4 grid gap-3 text-xs leading-relaxed text-stone-600 sm:grid-cols-2">
                  <p>
                    <span className="font-medium text-stone-800">Purchased:</span>{" "}
                    {shortDate(nowSpinning.purchase_date) ?? "Not dated"}
                  </p>
                  <p>
                    <span className="font-medium text-stone-800">Spin count:</span>{" "}
                    {nowSpinning.spin_count}
                  </p>
                  {nowSpinning.tracks.length ? (
                    <p className="sm:col-span-2">
                      <span className="font-medium text-stone-800">Tracks:</span>{" "}
                      {nowSpinning.tracks.join(" · ")}
                    </p>
                  ) : null}
                  {nowSpinning.favorite_tracks.length ? (
                    <p className="sm:col-span-2">
                      <span className="font-medium text-stone-800">Favorites:</span>{" "}
                      {nowSpinning.favorite_tracks.join(" · ")}
                    </p>
                  ) : null}
                  {nowSpinning.listening_notes ? (
                    <p className="whitespace-pre-line sm:col-span-2">
                      {nowSpinning.listening_notes}
                    </p>
                  ) : null}
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void putOnTurntable(nowSpinning, true)}
                    disabled={busyId === nowSpinning.id}
                    className="rounded-full bg-amber-800 px-4 py-2 text-xs font-medium text-white transition hover:bg-amber-900 disabled:opacity-50"
                  >
                    Log Another Spin (+1)
                  </button>
                  <button
                    type="button"
                    onClick={() => void takeOffTurntable(nowSpinning)}
                    disabled={busyId === nowSpinning.id}
                    className={buttonClass}
                  >
                    Take Off Turntable
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <span className="flex size-12 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-amber-800">
                <Headphones className="size-5" aria-hidden />
              </span>
              <h3 className="mt-3 font-serif text-xl text-zinc-900">
                An open seat at the turntable
              </h3>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-stone-500">
                Choose a record from the shelf or let the random spinner pick tonight&apos;s soundtrack.
              </p>
              <button
                type="button"
                onClick={() => void spinRandomRecord()}
                disabled={!ownedCount || spinningRandom}
                className="mt-4 rounded-full bg-amber-800 px-4 py-2 text-xs font-medium text-white hover:bg-amber-900 disabled:bg-stone-300"
              >
                Spin a record
              </button>
            </div>
          )}
        </section>

        <section aria-labelledby="shelf-heading">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-mono text-[9px] tracking-[0.18em] text-stone-500 uppercase">
                The collection
              </p>
              <h2 id="shelf-heading" className="font-serif text-2xl">
                The Record Shelf
              </h2>
            </div>
            {missingCoverCount ? (
              <button
                type="button"
                onClick={() => void fetchMissingCovers()}
                disabled={coverProgress !== null}
                className={buttonClass}
              >
                <Sparkles className="size-3.5" aria-hidden />
                {coverProgress
                  ? `Finding covers ${coverProgress.done}/${coverProgress.total}`
                  : `Fetch Missing Covers (${missingCoverCount})`}
              </button>
            ) : null}
          </div>

          {coverProgress ? (
            <div
              className="mb-4 h-1.5 overflow-hidden rounded-full bg-stone-200"
              role="progressbar"
              aria-label="Fetching missing album covers"
              aria-valuemin={0}
              aria-valuemax={coverProgress.total}
              aria-valuenow={coverProgress.done}
            >
              <div
                className="h-full rounded-full bg-amber-700 transition-all"
                style={{
                  width: `${Math.round((coverProgress.done / coverProgress.total) * 100)}%`,
                }}
              />
            </div>
          ) : null}

          <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-stone-200/90 bg-[#FCFBF9] p-3.5 sm:p-4">
            <div className="flex flex-wrap gap-1 rounded-full bg-stone-100 p-1 sm:w-fit">
              {tabs.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setSegment(tab.value)}
                  aria-pressed={segment === tab.value}
                  className={`rounded-full px-3.5 py-2 text-[11px] font-medium transition ${
                    segment === tab.value
                      ? "bg-white text-zinc-900 shadow-xs"
                      : "text-stone-500 hover:text-stone-800"
                  }`}
                >
                  {tab.label} <span className="ml-1 text-stone-400">{tab.count}</span>
                </button>
              ))}
            </div>

            <div className="grid gap-2 sm:grid-cols-[minmax(220px,1fr)_auto]">
              <label className="relative">
                <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-stone-400" aria-hidden />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search title, artist, genre, tracks, barcode…"
                  className="h-10 w-full rounded-xl border border-stone-200 bg-white pl-9 pr-3 text-xs text-zinc-900 outline-none placeholder:text-stone-400 focus:border-amber-700"
                />
              </label>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as SortMode)}
                aria-label="Sort records"
                className="h-10 rounded-xl border border-stone-200 bg-white px-3 text-xs text-stone-700 outline-none focus:border-amber-700"
              >
                <option value="recent">Recently Added</option>
                <option value="purchase">Purchase Date (Newest)</option>
                <option value="year">Year</option>
                <option value="spins">Most Spun</option>
                <option value="artist">Artist A–Z</option>
                <option value="album">Album A–Z</option>
              </select>
            </div>

            {genres.length ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[10px] font-medium tracking-wide text-stone-500 uppercase">
                  Genre
                </span>
                <button
                  type="button"
                  onClick={() => setGenreFilter("")}
                  aria-pressed={!genreFilter}
                  className={`rounded-full border px-2.5 py-1 text-[10px] transition ${
                    !genreFilter ? "border-amber-800 bg-amber-800 text-white" : "border-stone-200 text-stone-600 hover:bg-white"
                  }`}
                >
                  All
                </button>
                {genres.map((genre) => (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => setGenreFilter(genreFilter === genre ? "" : genre)}
                    aria-pressed={genreFilter === genre}
                    className={`rounded-full border px-2.5 py-1 text-[10px] transition ${
                      genreFilter === genre
                        ? "border-amber-800 bg-amber-800 text-white"
                        : "border-stone-200 text-stone-600 hover:bg-white"
                    }`}
                  >
                    {genre}
                  </button>
                ))}
              </div>
            ) : null}

            {moods.length ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[10px] font-medium tracking-wide text-stone-500 uppercase">
                  Mood
                </span>
                <button
                  type="button"
                  onClick={() => setMoodFilter("")}
                  aria-pressed={!moodFilter}
                  className={`rounded-full border px-2.5 py-1 text-[10px] transition ${
                    !moodFilter ? "border-amber-800 bg-amber-800 text-white" : "border-stone-200 text-stone-600 hover:bg-white"
                  }`}
                >
                  All
                </button>
                {moods.map((mood) => (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => setMoodFilter(moodFilter === mood ? "" : mood)}
                    aria-pressed={moodFilter === mood}
                    className={`rounded-full border px-2.5 py-1 text-[10px] transition ${
                      moodFilter === mood
                        ? "border-amber-800 bg-amber-800 text-white"
                        : "border-stone-200 text-stone-600 hover:bg-white"
                    }`}
                  >
                    {mood}
                  </button>
                ))}
              </div>
            ) : null}

            {genreFilter || moodFilter || search ? (
              <button
                type="button"
                onClick={() => {
                  setGenreFilter("");
                  setMoodFilter("");
                  setSearch("");
                }}
                className="self-start text-[10px] font-medium text-amber-800 underline-offset-2 hover:underline"
              >
                Clear filters
              </button>
            ) : null}
          </div>

          {visibleRecords.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5 xl:grid-cols-5">
              {visibleRecords.map((record) => (
                <VinylCard
                  key={record.id}
                  record={record}
                  busy={busyId === record.id}
                  onEdit={() => setEditing(record)}
                  onSetStatus={() => void changeStatus(record)}
                  onPutOnTurntable={() => void putOnTurntable(record)}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed border-stone-300 bg-[#FCFBF9] px-6 py-12 text-center">
              <Music2 className="mx-auto size-7 text-amber-800" aria-hidden />
              <h3 className="mt-3 font-serif text-xl">
                {records.length ? "No records match this shelf view" : "Your first sleeve is waiting"}
              </h3>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-stone-500">
                {records.length
                  ? "Try another search or clear the filters to see your full collection."
                  : "Add a favorite album or import a CSV to start your personal vinyl archive."}
              </p>
              {!records.length ? (
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-amber-800 px-4 py-2 text-xs font-medium text-white hover:bg-amber-900"
                >
                  <Plus className="size-3.5" aria-hidden />
                  Add your first record
                </button>
              ) : null}
            </div>
          )}
        </section>
      </div>

      {editing !== undefined ? (
        <MusicVinylModal
          record={editing}
          onClose={() => setEditing(undefined)}
          onSave={saveRecord}
        />
      ) : null}
      {importOpen ? (
        <ImportVinylsModal
          onClose={() => setImportOpen(false)}
          onImport={importRecords}
        />
      ) : null}
    </main>
  );
}
