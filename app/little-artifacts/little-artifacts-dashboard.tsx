"use client";

import imageCompression from "browser-image-compression";
import { ChevronLeft, ChevronRight, ImagePlus, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { upsertLittleArtifact } from "@/lib/supabase/queries/little-artifacts";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import { uploadLifeMemoryImageFromFile } from "@/lib/supabase/storage/memory-images";
import type { LittleArtifactRow } from "@/lib/supabase/types/little-artifacts";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

function dateKey(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function weekdayOffset(year: number, month: number) {
  return new Date(Date.UTC(year, month, 1)).getUTCDay();
}

function dateLabel(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year!, month! - 1, day!).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function ArtifactTile({
  date,
  artifact,
  onClick,
  compact = false,
}: {
  date: string;
  artifact: LittleArtifactRow | undefined;
  onClick: () => void;
  compact?: boolean;
}) {
  const day = date.slice(-2);
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${dateLabel(date)}${artifact?.title ? ` · ${artifact.title}` : ""}`}
      aria-label={`${dateLabel(date)}${artifact?.title ? `: ${artifact.title}` : ", add an artifact"}`}
      className={`group relative aspect-square min-w-0 overflow-hidden rounded-[4px] transition hover:z-10 hover:ring-2 hover:ring-amber-700/50 ${
        artifact
          ? "border border-stone-200/80 bg-[#F4EEE5]"
          : "border border-dotted border-stone-300 bg-[#FBF9F5] text-stone-400 hover:border-amber-600 hover:bg-white"
      } ${compact ? "text-[9px]" : "text-[10px]"}`}
    >
      {artifact?.image_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={artifact.image_url}
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-contain p-0.5 mix-blend-multiply"
        />
      ) : artifact?.title ? (
        <span className="absolute inset-0 flex items-center justify-center overflow-hidden px-1 text-center font-serif leading-tight text-stone-600">
          {artifact.title}
        </span>
      ) : null}
      {!artifact ? (
        <span className="absolute inset-x-0 bottom-0.5 text-center font-mono leading-none">
          {day}
        </span>
      ) : null}
      {artifact && (!compact || !artifact.image_url) ? (
        <span className="absolute bottom-0.5 right-0.5 rounded-sm bg-[#FFFCF8]/80 px-0.5 font-mono text-[8px] leading-none text-stone-500">
          {day}
        </span>
      ) : null}
    </button>
  );
}

function ArtifactEditor({
  date,
  artifact,
  onClose,
  onSaved,
}: {
  date: string;
  artifact: LittleArtifactRow | undefined;
  onClose: () => void;
  onSaved: (row: LittleArtifactRow) => void;
}) {
  const supabase = useMemo(() => createBrowserClientInstance(), []);
  const [title, setTitle] = useState(artifact?.title ?? "");
  const [note, setNote] = useState(artifact?.note ?? "");
  const [imageUrl, setImageUrl] = useState(artifact?.image_url ?? null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  function chooseImage(file: File | undefined) {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = file ? URL.createObjectURL(file) : null;
    setImageFile(file ?? null);
    setPreviewUrl(previewUrlRef.current);
  }

  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      let resolvedImageUrl = imageUrl;
      if (imageFile) {
        const auth = await requireAuthUser(supabase);
        if (auth.error || !auth.user) {
          throw new Error(formatSupabaseError(auth.error));
        }
        const compressed = await imageCompression(imageFile, {
          maxSizeMB: 0.6,
          maxWidthOrHeight: 1200,
          useWebWorker: true,
          fileType: "image/webp",
        });
        const uploaded = await uploadLifeMemoryImageFromFile(
          supabase,
          auth.user.id,
          compressed,
        );
        if (uploaded.error || !uploaded.publicUrl) {
          throw new Error(formatSupabaseError(uploaded.error));
        }
        resolvedImageUrl = uploaded.publicUrl;
      }

      const result = await upsertLittleArtifact(supabase, {
        entry_date: date,
        title: title.trim(),
        note: note.trim(),
        image_url: resolvedImageUrl,
      });
      if (result.error || !result.data) {
        throw new Error(formatSupabaseError(result.error));
      }
      onSaved(result.data);
    } catch (caught) {
      setError(formatSupabaseError(caught));
    } finally {
      setSaving(false);
    }
  }

  const displayedImage = previewUrl ?? imageUrl;

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <button
        type="button"
        className="absolute inset-0 bg-stone-900/30"
        aria-label="Close artifact editor"
        onClick={onClose}
      />
      <form
        onSubmit={(event) => void save(event)}
        role="dialog"
        aria-modal="true"
        className="relative z-10 flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-stone-200 bg-[#FFFCF8] shadow-2xl sm:rounded-2xl"
        aria-labelledby="artifact-editor-title"
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <div>
            <p className="font-mono text-[9px] tracking-[0.18em] text-stone-500 uppercase">
              Little Artifacts
            </p>
            <h2
              id="artifact-editor-title"
              className="mt-1 font-serif text-xl text-stone-900"
            >
              {dateLabel(date)}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-stone-500 hover:bg-stone-100"
            aria-label="Close artifact editor"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          <div className="flex min-h-44 items-center justify-center overflow-hidden rounded-xl border border-stone-200 bg-[#F5F0E7] p-3">
            {displayedImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={displayedImage}
                alt="Doodle preview"
                className="max-h-64 max-w-full object-contain mix-blend-multiply"
              />
            ) : (
              <div className="text-center text-stone-400">
                <ImagePlus className="mx-auto size-7" aria-hidden />
                <p className="mt-2 font-serif text-sm">A little space for today&apos;s drawing</p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50">
              <ImagePlus className="size-3.5" aria-hidden />
              {imageUrl || imageFile ? "Replace doodle" : "Upload doodle"}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => {
                  chooseImage(event.target.files?.[0]);
                  event.currentTarget.value = "";
                }}
              />
            </label>
            {displayedImage ? (
              <button
                type="button"
                onClick={() => {
                  setImageUrl(null);
                  chooseImage(undefined);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 px-3 py-2 text-xs text-stone-600 hover:bg-stone-100"
              >
                <Trash2 className="size-3.5" aria-hidden />
                Remove doodle
              </button>
            ) : null}
          </div>

          <label className="block">
            <span className="text-xs font-medium text-stone-600">Object name</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={100}
              placeholder="Iced latte & cardamom bun"
              className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2.5 font-serif text-base text-stone-900 placeholder:font-sans placeholder:text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-stone-600">
              A small memory note <span className="font-normal text-stone-400">(optional)</span>
            </span>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={500}
              rows={3}
              placeholder="A detail you want to remember…"
              className="mt-1 w-full resize-y rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm leading-relaxed text-stone-800"
            />
          </label>
          {error ? (
            <p role="alert" className="text-xs leading-relaxed text-red-700">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-stone-200 bg-[#FAF8F5] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-2 text-xs font-medium text-stone-600 hover:bg-stone-200/60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save artifact"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function LittleArtifactsDashboard({
  initialArtifacts,
  initialDate,
}: {
  initialArtifacts: LittleArtifactRow[];
  initialDate: string | null;
}) {
  const initialYear = initialDate
    ? Number(initialDate.slice(0, 4))
    : 2027;
  const [artifacts, setArtifacts] = useState(initialArtifacts);
  const [selectedYear, setSelectedYear] = useState(initialYear);
  const [selectedMonth, setSelectedMonth] = useState(
    initialDate ? Number(initialDate.slice(5, 7)) - 1 : 0,
  );
  const [view, setView] = useState<"year" | "month">("year");
  const [activeDate, setActiveDate] = useState<string | null>(initialDate);

  const artifactsByDate = useMemo(
    () => new Map(artifacts.map((artifact) => [artifact.entry_date, artifact])),
    [artifacts],
  );
  const years = useMemo(
    () =>
      [
        ...new Set([
          2027,
          2028,
          selectedYear,
          ...artifacts.map((artifact) => artifact.year),
        ]),
      ]
        .filter(Number.isInteger)
        .sort((a, b) => a - b),
    [artifacts, selectedYear],
  );
  const drawnCount = artifacts.filter(
    (artifact) => artifact.year === selectedYear && Boolean(artifact.image_url),
  ).length;
  const yearDayCount = new Date(Date.UTC(selectedYear, 1, 29)).getUTCDate() === 29
    ? 366
    : 365;

  function openEditor(date: string) {
    setActiveDate(date);
  }

  function saveArtifact(row: LittleArtifactRow) {
    setArtifacts((current) => {
      const withoutDate = current.filter(
        (artifact) => artifact.entry_date !== row.entry_date,
      );
      return [...withoutDate, row].sort((a, b) =>
        a.entry_date.localeCompare(b.entry_date),
      );
    });
    setActiveDate(null);
  }

  function renderTile(date: string, compact = false) {
    return (
      <ArtifactTile
        key={date}
        date={date}
        artifact={artifactsByDate.get(date)}
        onClick={() => openEditor(date)}
        compact={compact}
      />
    );
  }

  const selectedMonthLabel = MONTHS[selectedMonth]!;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 bg-[#FAF8F5] px-4 py-8 pb-24 sm:px-6 sm:py-10">
      <header className="mb-7 border-b border-stone-200 pb-6">
        <p className="font-mono text-[10px] tracking-[0.22em] text-stone-500 uppercase">
          A year of small things
        </p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-5">
          <div>
            <h1 className="font-serif text-4xl font-medium tracking-tight text-stone-900 sm:text-5xl">
              Little Artifacts
            </h1>
            <p className="mt-2 font-mono text-[10px] tracking-[0.12em] text-stone-500 uppercase">
              {drawnCount} / {yearDayCount} drawn
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="sr-only" htmlFor="artifact-year">
              Archive year
            </label>
            <select
              id="artifact-year"
              value={selectedYear}
              onChange={(event) => {
                setSelectedYear(Number(event.target.value));
                setSelectedMonth(0);
                setActiveDate(null);
              }}
              className="rounded-full border border-stone-300 bg-[#FFFCF8] px-3.5 py-2 text-sm font-medium text-stone-800"
            >
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
            <div
              className="flex rounded-full border border-stone-300 bg-[#FFFCF8] p-1"
              role="group"
              aria-label="Archive view"
            >
              {(["year", "month"] as const).map((nextView) => (
                <button
                  key={nextView}
                  type="button"
                  aria-pressed={view === nextView}
                  onClick={() => setView(nextView)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    view === nextView
                      ? "bg-stone-900 text-white"
                      : "text-stone-600 hover:bg-stone-100"
                  }`}
                >
                  {nextView === "year" ? "Year Grid" : "Month"}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {view === "year" ? (
        <div className="grid gap-x-6 gap-y-7 sm:grid-cols-2 xl:grid-cols-3">
          {MONTHS.map((month, monthIndex) => (
            <section key={month} aria-label={`${month} ${selectedYear}`}>
              <div className="mb-2 flex items-baseline justify-between border-b border-stone-200/80 pb-1.5">
                <h2 className="font-serif text-base text-stone-800">{month}</h2>
                <span className="font-mono text-[9px] text-stone-400">
                  {String(monthIndex + 1).padStart(2, "0")}
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: weekdayOffset(selectedYear, monthIndex) }).map(
                  (_, index) => (
                    <span
                      key={`spacer-${index}`}
                      aria-hidden
                      className="aspect-square"
                    />
                  ),
                )}
                {Array.from(
                  { length: daysInMonth(selectedYear, monthIndex) },
                  (_, index) =>
                    renderTile(dateKey(selectedYear, monthIndex, index + 1), true),
                )}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <section
          aria-label={`${selectedMonthLabel} ${selectedYear} calendar`}
          className="mx-auto max-w-3xl rounded-2xl border border-stone-200 bg-[#FFFCF8] p-4 shadow-xs sm:p-6"
        >
          <div className="mb-5 flex items-center justify-between">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => {
                if (selectedMonth === 0) {
                  setSelectedYear((year) => year - 1);
                  setSelectedMonth(11);
                } else {
                  setSelectedMonth((month) => month - 1);
                }
              }}
              className="rounded-full p-2 text-stone-500 hover:bg-stone-100"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <h2 className="font-serif text-2xl text-stone-900">
              {selectedMonthLabel} {selectedYear}
            </h2>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => {
                if (selectedMonth === 11) {
                  setSelectedYear((year) => year + 1);
                  setSelectedMonth(0);
                } else {
                  setSelectedMonth((month) => month + 1);
                }
              }}
              className="rounded-full p-2 text-stone-500 hover:bg-stone-100"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
          <div className="mb-2 grid grid-cols-7 gap-2 text-center">
            {WEEKDAYS.map((day) => (
              <span
                key={day}
                className="py-1 font-mono text-[9px] tracking-wide text-stone-400 uppercase"
              >
                {day}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: weekdayOffset(selectedYear, selectedMonth) }).map(
              (_, index) => (
                <span key={`month-spacer-${index}`} className="aspect-square" />
              ),
            )}
            {Array.from(
              { length: daysInMonth(selectedYear, selectedMonth) },
              (_, index) =>
                renderTile(dateKey(selectedYear, selectedMonth, index + 1)),
            )}
          </div>
        </section>
      )}

      {activeDate ? (
        <ArtifactEditor
          key={`${activeDate}:${artifactsByDate.get(activeDate)?.id ?? "new"}`}
          date={activeDate}
          artifact={artifactsByDate.get(activeDate)}
          onClose={() => setActiveDate(null)}
          onSaved={saveArtifact}
        />
      ) : null}
    </main>
  );
}
