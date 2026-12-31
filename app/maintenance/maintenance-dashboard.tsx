"use client";

import {
  Copy,
  FileText,
  Plus,
  Search,
  Trash2,
  Wrench,
} from "lucide-react";
import { useMemo, useState } from "react";

import { ManualModal } from "@/app/maintenance/manual-modal";
import { ManualPdfActions } from "@/app/maintenance/manual-pdf-actions";
import {
  resolveManualFiles,
  totalManualFileBytes,
} from "@/lib/supabase/manual-files";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { deleteManual, fetchManuals } from "@/lib/supabase/queries/manuals";
import {
  MANUAL_CATEGORIES,
  type Manual,
  type ManualCategory,
} from "@/lib/supabase/types/manuals";

const FILTER_CATEGORIES: ("All" | ManualCategory)[] = [
  "All",
  ...MANUAL_CATEGORIES,
];

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function pillClass() {
  return "rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[10px] font-medium text-zinc-600";
}

export function MaintenanceDashboard({
  initialManuals,
  initialError,
}: {
  initialManuals: Manual[];
  initialError: string | null;
}) {
  const [manuals, setManuals] = useState(initialManuals);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"All" | ManualCategory>("All");
  const [modalManual, setModalManual] = useState<Manual | null | "new">(null);
  const [toast, setToast] = useState<string | null>(null);
  const supabase = createBrowserClientInstance();

  const filteredManuals = useMemo(() => {
    const query = search.trim().toLowerCase();
    return manuals.filter((manual) => {
      if (category !== "All" && manual.category !== category) return false;
      if (!query) return true;
      return [
        manual.title,
        manual.brand,
        manual.model_number,
        manual.room,
        manual.notes,
        manual.warranty_notes,
      ].some((value) => value?.toLowerCase().includes(query));
    });
  }, [manuals, search, category]);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 5000);
  }

  function saveManual(saved: Manual, warning?: string) {
    setManuals((current) => {
      const exists = current.some((manual) => manual.id === saved.id);
      return exists
        ? current.map((manual) => (manual.id === saved.id ? saved : manual))
        : [saved, ...current];
    });
    if (warning) {
      showToast(warning);
    } else {
      showToast("Manual saved.");
    }
    void fetchManuals(supabase).then(({ data, error }) => {
      if (error) {
        showToast(`Saved, but refresh failed: ${formatSupabaseError(error)}`);
        return;
      }
      if (data) setManuals(data);
    });
  }

  async function removeManual(manual: Manual) {
    if (
      !window.confirm(
        `Delete "${manual.title}" and its PDF manual(s)? This cannot be undone.`,
      )
    ) {
      return;
    }
    const result = await deleteManual(supabase, manual);
    if (result.deleted) {
      setManuals((current) => current.filter((entry) => entry.id !== manual.id));
    }
    if (result.error) {
      const message = formatSupabaseError(result.error);
      showToast(
        result.deleted
          ? `Manual deleted, but its PDF could not be removed: ${message}`
          : `Could not delete manual: ${message}`,
      );
      return;
    }
    showToast("Manual deleted.");
  }

  async function copyModelNumber(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      showToast("Model number copied.");
    } catch (error) {
      showToast(`Could not copy model number: ${formatSupabaseError(error)}`);
    }
  }

  return (
    <>
      <main className="mx-auto w-full max-w-6xl px-3 py-6 sm:px-6 sm:py-10">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
              Maintenance
            </h1>
            <p className="mt-1 text-sm text-zinc-600">
              Scanned PDF manuals, model numbers &amp; warranty notes
            </p>
          </div>
          <button
            type="button"
            onClick={() => setModalManual("new")}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800"
          >
            <Plus className="size-4" aria-hidden="true" />
            Upload Manual
          </button>
        </header>

        {initialError ? (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            Manuals could not be loaded: {initialError}
          </div>
        ) : null}

        <section className="mb-5 space-y-3" aria-label="Manual filters">
          <label className="relative block max-w-xl">
            <Search
              className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search title, brand, model, room, or notes"
              aria-label="Search manuals"
              className="h-10 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-zinc-400"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {FILTER_CATEGORIES.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setCategory(value)}
                aria-pressed={category === value}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  category === value
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                {value}
              </button>
            ))}
          </div>
        </section>

        {filteredManuals.length ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredManuals.map((manual) => {
              const modelNumber = manual.model_number;
              const pdfFiles = resolveManualFiles(manual);
              const totalBytes = totalManualFileBytes(manual);
              return (
                <article
                  key={manual.id}
                  className="flex min-w-0 flex-col rounded-xl border border-zinc-200 bg-white p-4 shadow-sm"
                >
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-rose-100 bg-rose-50 text-rose-700">
                      <FileText className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-rose-700">
                        PDF Manual
                      </p>
                      <p className="text-[10px] text-zinc-500">
                        {pdfFiles.length > 1
                          ? `${pdfFiles.length} PDFs · ${formatFileSize(totalBytes)}`
                          : formatFileSize(totalBytes)}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] text-zinc-400">
                    <Wrench className="size-3" aria-hidden="true" />
                    Maintenance
                  </span>
                </div>

                <h2 className="break-words text-base font-semibold leading-snug text-zinc-900">
                  {manual.title}
                </h2>
                {manual.brand ? (
                  <p className="mt-1 text-sm text-zinc-600">{manual.brand}</p>
                ) : null}

                {modelNumber ? (
                  <div className="mt-2 flex min-w-0 items-center gap-1.5">
                    <span className="min-w-0 truncate font-mono text-xs text-zinc-600">
                      {modelNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyModelNumber(modelNumber)}
                      aria-label={`Copy model number ${modelNumber}`}
                      title="Copy model number"
                      className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                    >
                      <Copy className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span className={pillClass()}>{manual.category}</span>
                  {manual.room ? (
                    <span className={pillClass()}>{manual.room}</span>
                  ) : null}
                </div>

                {manual.warranty_notes || manual.notes ? (
                  <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-zinc-600">
                    {manual.warranty_notes && manual.notes
                      ? `${manual.warranty_notes} ${manual.notes}`
                      : manual.warranty_notes || manual.notes}
                  </p>
                ) : null}

                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <ManualPdfActions files={pdfFiles} />
                  <button
                    type="button"
                    onClick={() => setModalManual(manual)}
                    className="h-9 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeManual(manual)}
                    aria-label={`Delete ${manual.title}`}
                    title="Delete manual"
                    className="inline-flex size-9 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-5 py-14 text-center">
            <FileText
              className="mx-auto size-8 text-zinc-400"
              aria-hidden="true"
            />
            <h2 className="mt-3 text-sm font-semibold text-zinc-900">
              {search || category !== "All"
                ? "No manuals match your filters"
                : "Your manual library is ready"}
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              {search || category !== "All"
                ? "Try a different search or category."
                : "Add a PDF manual to keep appliance details close at hand."}
            </p>
            {!search && category === "All" ? (
              <button
                type="button"
                onClick={() => setModalManual("new")}
                className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Upload your first manual
              </button>
            ) : null}
          </div>
        )}
      </main>

      {modalManual !== null ? (
        <ManualModal
          key={modalManual === "new" ? "new" : modalManual.id}
          manual={modalManual === "new" ? null : modalManual}
          onClose={() => setModalManual(null)}
          onSaved={saveManual}
        />
      ) : null}
      {toast ? (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-[90] max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-center text-sm font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      ) : null}
    </>
  );
}
