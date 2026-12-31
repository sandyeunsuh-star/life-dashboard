"use client";

import { FileText, Upload, X } from "lucide-react";
import { useId, useRef, useState } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError, logSupabaseError } from "@/lib/supabase/errors";
import { titleFromFileName } from "@/lib/supabase/filename";
import { resolveManualFiles } from "@/lib/supabase/manual-files";
import { upsertManual } from "@/lib/supabase/queries/manuals";
import {
  getManualPdfPublicUrl,
  manualPdfObjectPath,
  removeManualPdfs,
  uploadManualPdf,
} from "@/lib/supabase/storage/manuals";
import {
  MANUAL_CATEGORIES,
  type Manual,
  type ManualCategory,
  type ManualFile,
} from "@/lib/supabase/types/manuals";

const labelClass = "mb-1.5 block text-xs font-medium text-zinc-700";
const inputClass =
  "h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-zinc-400";
const textareaClass =
  "w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-zinc-400";

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isPdfFile(file: File) {
  return (
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  );
}

export function ManualModal({
  manual,
  onClose,
  onSaved,
}: {
  manual: Manual | null;
  onClose: () => void;
  onSaved: (manual: Manual, warning?: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formId = useId();
  const [title, setTitle] = useState(manual?.title ?? "");
  const [brand, setBrand] = useState(manual?.brand ?? "");
  const [modelNumber, setModelNumber] = useState(manual?.model_number ?? "");
  const [category, setCategory] = useState<ManualCategory>(
    manual?.category ?? MANUAL_CATEGORIES[0],
  );
  const [room, setRoom] = useState(manual?.room ?? "");
  const [purchaseDate, setPurchaseDate] = useState(manual?.purchase_date ?? "");
  const [warrantyNotes, setWarrantyNotes] = useState(
    manual?.warranty_notes ?? "",
  );
  const [notes, setNotes] = useState(manual?.notes ?? "");
  const [keptFiles, setKeptFiles] = useState<ManualFile[]>(() =>
    manual ? resolveManualFiles(manual) : [],
  );
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const originalPaths = manual ? resolveManualFiles(manual).map((f) => f.path) : [];

  function addPendingPdfs(files: FileList | File[]) {
    const incoming = [...files].filter(isPdfFile);
    if (incoming.length === 0) {
      setErrorMessage("Choose PDF file(s).");
      return;
    }
    setErrorMessage("");
    setPendingFiles((current) => [...current, ...incoming]);
    if (!title.trim() && incoming[0]) {
      setTitle(titleFromFileName(incoming[0].name));
    }
  }

  function removeKeptFile(path: string) {
    setKeptFiles((current) => current.filter((f) => f.path !== path));
  }

  function removePendingFile(index: number) {
    setPendingFiles((current) => current.filter((_, i) => i !== index));
  }

  function reportSaveError(context: string, error: unknown) {
    console.error(`[maintenance/manual] ${context}:`, error);
    logSupabaseError(context, error);
    setErrorMessage(formatSupabaseError(error));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) {
      setErrorMessage("Item title is required.");
      return;
    }
    if (keptFiles.length === 0 && pendingFiles.length === 0) {
      setErrorMessage("Attach at least one PDF manual.");
      return;
    }

    setSaving(true);
    setErrorMessage("");
    const supabase = createBrowserClientInstance();
    const uploadedPaths: string[] = [];

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) throw new Error("You must be signed in to save a manual.");

      const uploadedNew: ManualFile[] = [];
      for (const file of pendingFiles) {
        const fileId = crypto.randomUUID();
        const path = manualPdfObjectPath(user.id, fileId, file.name);
        const uploadResult = await uploadManualPdf(supabase, path, file);
        if (uploadResult.error) {
          const wrapped = new Error(
            `Upload failed for “${file.name}”: ${formatSupabaseError(uploadResult.error)}`,
          );
          console.error("[maintenance/manual] PDF upload failed:", {
            path,
            fileName: file.name,
            error: uploadResult.error,
          });
          throw wrapped;
        }
        uploadedPaths.push(path);
        uploadedNew.push({
          path,
          url: getManualPdfPublicUrl(supabase, path),
          name: file.name,
          size: file.size,
        });
      }

      const manualFiles = [...keptFiles, ...uploadedNew];
      const primary = manualFiles[0]!;

      const result = await upsertManual(supabase, {
        id: manual?.id,
        title,
        brand,
        model_number: modelNumber,
        category,
        room,
        purchase_date: purchaseDate,
        warranty_notes: warrantyNotes,
        notes,
        pdf_url: primary.url,
        pdf_path: primary.path,
        file_size_bytes: primary.size,
        manual_files: manualFiles,
      });
      if (result.error) {
        console.error("[maintenance/manual] upsertManual failed:", {
          error: result.error,
          fileCount: manualFiles.length,
        });
        throw result.error;
      }
      if (!result.data) {
        throw new Error(
          "The manual could not be saved (no row returned). Check Supabase RLS policies for manuals.",
        );
      }

      const finalPaths = new Set(manualFiles.map((f) => f.path));
      const pathsToRemove = originalPaths.filter((p) => !finalPaths.has(p));
      let warning: string | undefined;
      if (pathsToRemove.length > 0) {
        const removeResult = await removeManualPdfs(supabase, pathsToRemove);
        if (removeResult.error) {
          logSupabaseError("replaceManualPdf cleanup", removeResult.error);
          warning = `Manual saved, but some removed PDFs could not be deleted from storage: ${formatSupabaseError(removeResult.error)}`;
        }
      }

      onSaved(result.data, warning);
      onClose();
    } catch (error) {
      if (uploadedPaths.length > 0) {
        const cleanupResult = await removeManualPdfs(supabase, uploadedPaths);
        if (cleanupResult.error) {
          console.error(
            "[maintenance/manual] upload rollback failed:",
            cleanupResult.error,
          );
          logSupabaseError("saveManual upload cleanup", cleanupResult.error);
        }
      }
      reportSaveError("save manual", error);
    } finally {
      setSaving(false);
    }
  }

  const hasAttachments = keptFiles.length > 0 || pendingFiles.length > 0;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-zinc-900/30 p-0 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${formId}-title`}
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-xl sm:rounded-2xl"
      >
        <header className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2
              id={`${formId}-title`}
              className="text-base font-semibold text-zinc-900"
            >
              {manual ? "Edit Manual" : "Upload Manual"}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Keep the details you need for repairs and warranty claims.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close manual form"
            className="inline-flex size-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <form
          id={formId}
          onSubmit={(event) => void handleSubmit(event)}
          className="min-h-0 overflow-y-auto"
        >
          <div className="space-y-4 p-5">
            <div>
              <span className={labelClass}>PDF Manuals</span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragOver(false);
                  addPendingPdfs(event.dataTransfer.files);
                }}
                className={`flex min-h-20 w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed px-4 py-4 text-center transition ${
                  dragOver
                    ? "border-zinc-500 bg-zinc-50"
                    : "border-zinc-300 bg-zinc-50/70 hover:border-zinc-400"
                }`}
              >
                <Upload className="size-5 text-zinc-500" aria-hidden />
                <span className="text-sm font-medium text-zinc-800">
                  {hasAttachments
                    ? "Add more PDFs"
                    : "Drop PDFs here or click to choose"}
                </span>
                <span className="text-xs text-zinc-500">
                  One or more PDF files
                </span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                multiple
                className="sr-only"
                onChange={(event) => {
                  if (event.target.files?.length) {
                    addPendingPdfs(event.target.files);
                  }
                  event.currentTarget.value = "";
                }}
              />
              {hasAttachments ? (
                <ul className="mt-2 space-y-1.5">
                  {keptFiles.map((file) => (
                    <li
                      key={file.path}
                      className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-2"
                    >
                      <FileText
                        className="size-4 shrink-0 text-zinc-500"
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1 truncate text-sm text-zinc-800">
                        {file.name}
                      </span>
                      <span className="shrink-0 text-[10px] text-zinc-500">
                        {formatFileSize(file.size)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeKeptFile(file.path)}
                        aria-label={`Remove ${file.name}`}
                        className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                      >
                        <X className="size-3.5" aria-hidden />
                      </button>
                    </li>
                  ))}
                  {pendingFiles.map((file, index) => (
                    <li
                      key={`pending-${file.name}-${index}`}
                      className="flex items-center gap-2 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-2.5 py-2"
                    >
                      <FileText
                        className="size-4 shrink-0 text-zinc-500"
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1 truncate text-sm text-zinc-800">
                        {file.name}
                      </span>
                      <span className="shrink-0 text-[10px] text-zinc-500">
                        {formatFileSize(file.size)}
                      </span>
                      <span className="shrink-0 text-[10px] font-medium text-emerald-700">
                        New
                      </span>
                      <button
                        type="button"
                        onClick={() => removePendingFile(index)}
                        aria-label={`Remove ${file.name}`}
                        className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                      >
                        <X className="size-3.5" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <div>
              <label htmlFor={`${formId}-title`} className={labelClass}>
                Item Title <span className="text-rose-600">*</span>
              </label>
              <input
                id={`${formId}-title`}
                required
                autoFocus
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Dyson V12 Detect Slim"
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={`${formId}-brand`} className={labelClass}>
                  Brand
                </label>
                <input
                  id={`${formId}-brand`}
                  value={brand}
                  onChange={(event) => setBrand(event.target.value)}
                  placeholder="Dyson"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor={`${formId}-model`} className={labelClass}>
                  Model Number
                </label>
                <input
                  id={`${formId}-model`}
                  value={modelNumber}
                  onChange={(event) => setModelNumber(event.target.value)}
                  placeholder="SV46"
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={`${formId}-category`} className={labelClass}>
                  Category
                </label>
                <select
                  id={`${formId}-category`}
                  value={category}
                  onChange={(event) =>
                    setCategory(event.target.value as ManualCategory)
                  }
                  className={inputClass}
                >
                  {MANUAL_CATEGORIES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${formId}-room`} className={labelClass}>
                  Room
                </label>
                <input
                  id={`${formId}-room`}
                  value={room}
                  onChange={(event) => setRoom(event.target.value)}
                  placeholder="Kitchen"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label htmlFor={`${formId}-purchase-date`} className={labelClass}>
                Purchase Date
              </label>
              <input
                id={`${formId}-purchase-date`}
                type="date"
                value={purchaseDate}
                onChange={(event) => setPurchaseDate(event.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor={`${formId}-warranty`} className={labelClass}>
                Warranty Notes
              </label>
              <textarea
                id={`${formId}-warranty`}
                rows={2}
                value={warrantyNotes}
                onChange={(event) => setWarrantyNotes(event.target.value)}
                placeholder="Warranty period, registration details, or service contact"
                className={textareaClass}
              />
            </div>

            <div>
              <label htmlFor={`${formId}-notes`} className={labelClass}>
                Maintenance Notes
              </label>
              <textarea
                id={`${formId}-notes`}
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Filter size, service schedule, or useful tips"
                className={textareaClass}
              />
            </div>

            {errorMessage ? (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800"
              >
                {errorMessage}
              </div>
            ) : null}
          </div>
        </form>

        <footer className="shrink-0 border-t border-zinc-200 bg-white px-5 py-4">
          {errorMessage ? (
            <p
              role="alert"
              className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
            >
              {errorMessage}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="h-10 rounded-lg border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form={formId}
              disabled={saving}
              className="h-10 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
            >
              {saving ? "Saving..." : manual ? "Save Changes" : "Save Manual"}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}