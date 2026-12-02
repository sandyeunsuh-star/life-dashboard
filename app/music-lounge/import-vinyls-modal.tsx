"use client";

import { FileSpreadsheet, Upload, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { parseMusicVinylCsv } from "@/lib/music-lounge/csv-import";
import type { MusicVinylCsvRow } from "@/lib/supabase/types/music-lounge";

const buttonClass =
  "rounded-full border border-stone-200 px-4 py-2 text-xs font-medium text-stone-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50";

export function ImportVinylsModal({
  onClose,
  onImport,
}: {
  onClose: () => void;
  onImport: (
    rows: MusicVinylCsvRow[],
    autoFetch: boolean,
    onProgress: (done: number, total: number) => void,
  ) => Promise<number>;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<MusicVinylCsvRow[]>([]);
  const [skippedCount, setSkippedCount] = useState(0);
  const [autoFetch, setAutoFetch] = useState(true);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");

  const preview = useMemo(() => rows.slice(0, 8), [rows]);

  async function loadFile(file?: File) {
    if (!file) return;
    if (!file.name.toLocaleLowerCase().endsWith(".csv")) {
      setError("Choose a .csv file to import.");
      return;
    }
    setLoadingFile(true);
    setError("");
    try {
      const parsed = parseMusicVinylCsv(await file.text());
      setFileName(file.name);
      setRows(parsed.records);
      setSkippedCount(parsed.skippedCount);
      if (!parsed.records.length) {
        setError("No rows with both an album title and artist were found.");
      }
    } catch (parseError) {
      setFileName(file.name);
      setRows([]);
      setSkippedCount(0);
      setError(
        parseError instanceof Error
          ? parseError.message
          : "Could not read this CSV file.",
      );
    } finally {
      setLoadingFile(false);
    }
  }

  async function importRows() {
    if (!rows.length || importing) return;
    setImporting(true);
    setError("");
    try {
      await onImport(rows, autoFetch, (done, total) => setProgress({ done, total }));
    } catch (importError) {
      setError(
        importError instanceof Error
          ? importError.message
          : "Could not import these records.",
      );
      setImporting(false);
      setProgress(null);
    }
  }

  const percent = progress?.total
    ? Math.round((progress.done / progress.total) * 100)
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !importing) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="vinyl-import-heading"
        className="max-h-[94dvh] w-full max-w-5xl overflow-y-auto rounded-t-3xl border border-stone-200 bg-[#FCFBF9] p-5 shadow-2xl sm:rounded-3xl sm:p-7"
      >
        <header className="mb-5 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-900">
              <FileSpreadsheet className="size-5" aria-hidden />
            </span>
            <div>
              <p className="font-mono text-[9px] tracking-[0.18em] text-stone-500 uppercase">
                Vinyl spreadsheet
              </p>
              <h2 id="vinyl-import-heading" className="mt-1 font-serif text-2xl text-zinc-900">
                Import Records from CSV
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-stone-500">
                Title, Artists / Artist(s), Master Release Code, Tracks, Year, Genre, Style, Barcode, and Purchase Date are recognized.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            aria-label="Close import dialog"
            className="rounded-full p-2 text-stone-500 hover:bg-white disabled:opacity-40"
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>

        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={(event) => {
            void loadFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={loadingFile || importing}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-stone-300 bg-white px-4 py-5 text-sm text-stone-600 transition hover:border-amber-700 hover:bg-amber-50/40 disabled:opacity-50"
        >
          <Upload className="size-4" aria-hidden />
          {loadingFile
            ? "Reading CSV…"
            : fileName
              ? `Choose a different file · ${fileName}`
              : "Choose vinyl collection CSV"}
        </button>

        {rows.length ? (
          <>
            <div className="mt-4 grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
              <div>
                <p className="font-serif text-lg text-zinc-900">
                  {rows.length} {rows.length === 1 ? "record" : "records"} ready to import
                </p>
                <p className="mt-0.5 text-[11px] text-stone-500">
                  {fileName}
                  {skippedCount
                    ? ` · ${skippedCount} row${skippedCount === 1 ? "" : "s"} skipped (missing title or artist)`
                    : ""}
                </p>
              </div>
              <label className="flex max-w-sm items-start gap-2 text-xs leading-relaxed text-stone-600">
                <input
                  type="checkbox"
                  checked={autoFetch}
                  onChange={(event) => setAutoFetch(event.target.checked)}
                  disabled={importing}
                  className="mt-0.5 size-4 accent-amber-800"
                />
                Auto-fetch album covers during import (iTunes 600×600)
              </label>
            </div>

            {progress ? (
              <div className="mt-3 rounded-xl border border-amber-100 bg-amber-50/70 px-4 py-3">
                <div className="mb-2 flex justify-between text-[10px] text-amber-900">
                  <span>Looking up album sleeves…</span>
                  <span>{progress.done} / {progress.total}</span>
                </div>
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-amber-100"
                  role="progressbar"
                  aria-label="Fetching album covers"
                  aria-valuemin={0}
                  aria-valuemax={progress.total}
                  aria-valuenow={progress.done}
                >
                  <div
                    className="h-full rounded-full bg-amber-800 transition-all"
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </div>
            ) : null}

            <div className="mt-4 overflow-hidden rounded-2xl border border-stone-200 bg-white">
              <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
                <h3 className="text-[10px] font-semibold tracking-wide text-stone-700 uppercase">
                  Import preview
                </h3>
                <span className="text-[10px] text-stone-400">
                  Showing first {preview.length} of {rows.length}
                </span>
              </div>
              <div className="max-h-80 overflow-auto">
                <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-stone-50 text-[9px] tracking-wide text-stone-500 uppercase">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">Title</th>
                      <th className="px-3 py-2.5 font-medium">Artist</th>
                      <th className="px-3 py-2.5 font-medium">Master Code</th>
                      <th className="px-3 py-2.5 font-medium">Tracks</th>
                      <th className="px-3 py-2.5 font-medium">Year</th>
                      <th className="px-3 py-2.5 font-medium">Genre / Style</th>
                      <th className="px-3 py-2.5 font-medium">Barcode</th>
                      <th className="px-3 py-2.5 font-medium">Purchase Date</th>
                      <th className="px-3 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {preview.map((record, index) => (
                      <tr key={`${record.title}-${record.artist}-${index}`}>
                        <td className="max-w-40 truncate px-3 py-2.5 font-serif text-sm text-zinc-900">
                          {record.title}
                        </td>
                        <td className="max-w-36 truncate px-3 py-2.5 text-stone-600">{record.artist}</td>
                        <td className="px-3 py-2.5 font-mono text-[10px] text-stone-500">{record.master_release_code ?? "—"}</td>
                        <td className="max-w-40 truncate px-3 py-2.5 text-stone-600">{record.tracks.join(", ") || "—"}</td>
                        <td className="px-3 py-2.5 text-stone-600">{record.release_year ?? "—"}</td>
                        <td className="max-w-40 truncate px-3 py-2.5 text-stone-600">
                          {[record.genre, ...record.styles].filter(Boolean).join(" · ") || "—"}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[10px] text-stone-500">{record.barcode ?? "—"}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-stone-600">{record.purchase_date ?? "—"}</td>
                        <td className="px-3 py-2.5">
                          <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-medium text-emerald-800">
                            Owned
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : null}

        {error ? (
          <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-relaxed text-rose-800">
            {error}
          </p>
        ) : null}

        <footer className="mt-5 flex flex-wrap justify-end gap-2 border-t border-stone-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            className={buttonClass}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void importRows()}
            disabled={!rows.length || importing || loadingFile}
            className="rounded-full bg-amber-800 px-5 py-2 text-xs font-medium text-white transition hover:bg-amber-900 disabled:cursor-not-allowed disabled:bg-stone-300"
          >
            {importing ? "Importing…" : `Import ${rows.length} ${rows.length === 1 ? "record" : "records"}`}
          </button>
        </footer>
      </section>
    </div>
  );
}
