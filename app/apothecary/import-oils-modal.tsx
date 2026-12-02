"use client";

import { FileSpreadsheet, Upload } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { parseApothecaryCsv } from "@/lib/apothecary/csv-import";
import type {
  ApothecaryCsvImportRow,
  ApothecaryOilStatus,
} from "@/lib/supabase/types/apothecary";

const buttonClass =
  "rounded-full border border-stone-200 px-3 py-1.5 text-[11px] font-medium transition";

function StatusBadge({ status }: { status: ApothecaryOilStatus }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-1 text-[10px] font-medium ${
        status === "owned"
          ? "bg-emerald-50 text-emerald-800"
          : "bg-stone-100 text-stone-600"
      }`}
    >
      {status === "owned" ? "Owned" : "Wishlist"}
    </span>
  );
}

export function ApothecaryImportModal({
  onClose,
  onImport,
}: {
  onClose: () => void;
  onImport: (
    rows: ApothecaryCsvImportRow[],
    updateExisting: boolean,
  ) => Promise<number>;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [parsedRows, setParsedRows] = useState<ApothecaryCsvImportRow[]>([]);
  const [skippedCount, setSkippedCount] = useState(0);
  const [defaultStatus, setDefaultStatus] =
    useState<ApothecaryOilStatus>("wishlist");
  const [updateExisting, setUpdateExisting] = useState(true);
  const [loadingFile, setLoadingFile] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const oils = useMemo(
    () =>
      parsedRows.map((row) => {
        const status = row.ownershipSpecified ? row.status : defaultStatus;
        return { ...row, status, ownership_status: status };
      }),
    [parsedRows, defaultStatus],
  );

  async function loadFile(file?: File) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setError("Choose a .csv file to import.");
      return;
    }

    setLoadingFile(true);
    setError(null);
    try {
      const result = parseApothecaryCsv(await file.text());
      setFileName(file.name);
      setParsedRows(result.oils);
      setSkippedCount(result.skippedCount);
      if (result.oils.length === 0) {
        setError('No rows with a non-empty "Name" value were found.');
      }
    } catch (parseError) {
      setFileName(file.name);
      setParsedRows([]);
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
    if (!oils.length || importing) return;
    setImporting(true);
    setError(null);
    try {
      await onImport(oils, updateExisting);
    } catch (importError) {
      setError(
        importError instanceof Error
          ? importError.message
          : "Could not import these oils.",
      );
      setImporting(false);
    }
  }

  const preview = oils.slice(0, 8);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !importing) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="apothecary-import-heading"
        className="max-h-[94dvh] w-full max-w-5xl overflow-y-auto rounded-t-3xl border border-stone-200 bg-[#FAF8F5] p-5 shadow-2xl sm:rounded-3xl sm:p-7"
      >
        <header className="mb-5 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
              <FileSpreadsheet className="size-5" aria-hidden />
            </span>
            <div>
              <p className="font-mono text-[10px] tracking-[0.18em] text-stone-500 uppercase">
                Collections spreadsheet
              </p>
              <h2
                id="apothecary-import-heading"
                className="mt-1 font-serif text-2xl text-zinc-900"
              >
                Import Oils from CSV
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-stone-500">
                Name, Brand, Sets, Mood, Scent Type, Size, No., Count, and Owned columns are recognized.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close import dialog"
            onClick={onClose}
            disabled={importing}
            className="rounded-full px-3 py-1.5 text-sm text-stone-500 hover:bg-white disabled:opacity-40"
          >
            ×
          </button>
        </header>

        <div className="space-y-4">
          <input
            ref={fileInput}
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
            onClick={() => fileInput.current?.click()}
            disabled={loadingFile || importing}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-stone-300 bg-white px-4 py-5 text-sm text-stone-600 transition hover:border-stone-400 hover:bg-stone-50 disabled:opacity-50"
          >
            <Upload className="size-4" aria-hidden />
            {loadingFile
              ? "Reading CSV…"
              : fileName
                ? `Choose a different file · ${fileName}`
                : "Choose Collections CSV"}
          </button>

          {oils.length ? (
            <>
              <section className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                <div>
                  <p className="font-serif text-lg text-zinc-900">
                    {oils.length} {oils.length === 1 ? "oil" : "oils"} ready to import
                  </p>
                  <p className="mt-0.5 text-[11px] text-stone-500">
                    {fileName}
                    {skippedCount ? ` · ${skippedCount} row${skippedCount === 1 ? "" : "s"} skipped (empty Name)` : ""}
                  </p>
                </div>
                <div className="flex flex-col gap-3">
                  <div
                    className="flex flex-wrap gap-1 rounded-full bg-stone-100 p-1"
                    role="group"
                    aria-label="Default status for blank Owned cells"
                  >
                    {([
                      ["wishlist", "Import blank rows as Wishlist"],
                      ["owned", "Import blank rows as Owned"],
                    ] as const).map(([status, label]) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setDefaultStatus(status)}
                        aria-pressed={defaultStatus === status}
                        className={`rounded-full px-3 py-1.5 text-[10px] font-medium transition ${
                          defaultStatus === status
                            ? "bg-white text-zinc-900 shadow-xs"
                            : "text-stone-500 hover:text-stone-800"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <label className="flex items-start gap-2 text-xs leading-relaxed text-stone-600">
                    <input
                      type="checkbox"
                      checked={updateExisting}
                      onChange={(event) => setUpdateExisting(event.target.checked)}
                      className="mt-0.5 size-4 accent-stone-800"
                    />
                    Update existing oils with matching Name &amp; Brand
                  </label>
                </div>
              </section>

              <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
                <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
                  <h3 className="text-xs font-semibold tracking-wide text-stone-700 uppercase">
                    Import preview
                  </h3>
                  <span className="text-[10px] text-stone-400">
                    Showing first {preview.length} of {oils.length}
                  </span>
                </div>
                <div className="max-h-80 overflow-auto">
                  <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-stone-50 text-[10px] tracking-wide text-stone-500 uppercase">
                      <tr>
                        <th className="px-3 py-2.5 font-medium">No.</th>
                        <th className="px-3 py-2.5 font-medium">Name</th>
                        <th className="px-3 py-2.5 font-medium">Brand</th>
                        <th className="px-3 py-2.5 font-medium">Sets</th>
                        <th className="px-3 py-2.5 font-medium">Mood</th>
                        <th className="px-3 py-2.5 font-medium">Scent Type</th>
                        <th className="px-3 py-2.5 font-medium">Size</th>
                        <th className="px-3 py-2.5 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {preview.map((oil, index) => (
                        <tr key={`${oil.catalog_number ?? "row"}-${oil.name}-${index}`}>
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-stone-500">
                            {oil.catalog_number ?? "—"}
                          </td>
                          <td className="max-w-40 truncate px-3 py-2.5 font-medium text-zinc-900">
                            {oil.name}
                          </td>
                          <td className="max-w-36 truncate px-3 py-2.5 text-stone-600">
                            {oil.brand ?? "—"}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex max-w-56 flex-wrap gap-1">
                              {oil.sets.length
                                ? oil.sets.map((set) => (
                                    <span key={set} className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] text-stone-600">
                                      {set}
                                    </span>
                                  ))
                                : <span className="text-stone-400">—</span>}
                            </div>
                          </td>
                          <td className="max-w-32 truncate px-3 py-2.5 text-stone-600">
                            {oil.moods.join(", ") || "—"}
                          </td>
                          <td className="max-w-32 truncate px-3 py-2.5 text-stone-600">
                            {oil.scent_types.join(", ") || "—"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-stone-600">
                            {oil.bottle_size ?? "—"}
                          </td>
                          <td className="px-3 py-2.5">
                            <StatusBadge status={oil.status} />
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
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
              {error}
            </p>
          ) : null}

          <footer className="flex flex-wrap justify-end gap-2 border-t border-stone-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={importing}
              className={`${buttonClass} text-stone-600 hover:bg-white disabled:opacity-40`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void importRows()}
              disabled={!oils.length || importing || loadingFile}
              className="rounded-full bg-zinc-900 px-5 py-2 text-xs font-medium text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:bg-stone-300"
            >
              {importing ? "Importing…" : `Import ${oils.length} ${oils.length === 1 ? "oil" : "oils"}`}
            </button>
          </footer>
        </div>
      </section>
    </div>
  );
}
