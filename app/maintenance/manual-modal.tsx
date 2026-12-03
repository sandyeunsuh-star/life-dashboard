"use client";

import { FileText, Upload, X } from "lucide-react";
import { useId, useRef, useState } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError, logSupabaseError } from "@/lib/supabase/errors";
import { upsertManual } from "@/lib/supabase/queries/manuals";
import {
  getManualPdfPublicUrl,
  manualObjectPath,
  removeManualPdf,
  uploadManualPdf,
} from "@/lib/supabase/storage/manuals";
import { titleFromFileName } from "@/lib/supabase/filename";
import {
  MANUAL_CATEGORIES,
  type Manual,
  type ManualCategory,
} from "@/lib/supabase/types/manuals";

const labelClass = "mb-1.5 block text-xs font-medium text-zinc-700";
const inputClass =
  "h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-zinc-400";
const textareaClass =
  "w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-zinc-400";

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
  const [pendingPdf, setPendingPdf] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  function choosePdf(file: File | undefined) {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setErrorMessage("Choose a PDF file.");
      return;
    }
    setErrorMessage("");
    setPendingPdf(file);
    if (!title.trim()) setTitle(titleFromFileName(file.name));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) {
      setErrorMessage("Item title is required.");
      return;
    }
    if (!manual && !pendingPdf) {
      setErrorMessage("Choose a PDF manual to upload.");
      return;
    }

    setSaving(true);
    setErrorMessage("");
    const supabase = createBrowserClientInstance();
    let uploadedPath: string | null = null;

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) throw new Error("You must be signed in to save a manual.");

      let pdfPath = manual?.pdf_path ?? "";
      let pdfUrl = manual?.pdf_url ?? "";
      let fileSizeBytes = manual?.file_size_bytes ?? 0;

      if (pendingPdf) {
        pdfPath = manualObjectPath(user.id, crypto.randomUUID());
        const uploadResult = await uploadManualPdf(
          supabase,
          pdfPath,
          pendingPdf,
        );
        if (uploadResult.error) throw uploadResult.error;
        uploadedPath = pdfPath;
        pdfUrl = getManualPdfPublicUrl(supabase, pdfPath);
        fileSizeBytes = pendingPdf.size;
      }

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
        pdf_url: pdfUrl,
        pdf_path: pdfPath,
        file_size_bytes: fileSizeBytes,
      });
      if (result.error) throw result.error;
      if (!result.data) throw new Error("The manual could not be saved.");

      let warning: string | undefined;
      if (uploadedPath && manual?.pdf_path && manual.pdf_path !== uploadedPath) {
        const removeResult = await removeManualPdf(supabase, manual.pdf_path);
        if (removeResult.error) {
          logSupabaseError("replaceManualPdf cleanup", removeResult.error);
          warning = `Manual saved, but the previous PDF could not be removed: ${formatSupabaseError(removeResult.error)}`;
        }
      }

      onSaved(result.data, warning);
      onClose();
    } catch (error) {
      if (uploadedPath) {
        const cleanupResult = await removeManualPdf(supabase, uploadedPath);
        if (cleanupResult.error) {
          logSupabaseError("saveManual upload cleanup", cleanupResult.error);
        }
      }
      setErrorMessage(formatSupabaseError(error));
    } finally {
      setSaving(false);
    }
  }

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
              <span className={labelClass}>PDF Manual</span>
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
                  choosePdf(event.dataTransfer.files[0]);
                }}
                className={`flex min-h-24 w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed px-4 py-4 text-center transition ${
                  dragOver
                    ? "border-zinc-500 bg-zinc-50"
                    : "border-zinc-300 bg-zinc-50/70 hover:border-zinc-400"
                }`}
              >
                {pendingPdf ? (
                  <>
                    <FileText className="size-5 text-zinc-600" aria-hidden />
                    <span className="max-w-full truncate text-sm font-medium text-zinc-800">
                      {pendingPdf.name}
                    </span>
                    <span className="text-xs text-zinc-500">
                      {manual ? "Ready to replace PDF" : "Ready to upload"}
                    </span>
                  </>
                ) : manual ? (
                  <>
                    <FileText className="size-5 text-zinc-500" aria-hidden />
                    <span className="text-sm font-medium text-zinc-800">
                      Replace the current PDF
                    </span>
                    <span className="text-xs text-zinc-500">
                      Drop a PDF here or click to choose
                    </span>
                  </>
                ) : (
                  <>
                    <Upload className="size-5 text-zinc-500" aria-hidden />
                    <span className="text-sm font-medium text-zinc-800">
                      Drop a PDF here or click to choose
                    </span>
                    <span className="text-xs text-zinc-500">
                      PDF files only
                    </span>
                  </>
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                className="sr-only"
                onChange={(event) => {
                  choosePdf(event.target.files?.[0]);
                  event.currentTarget.value = "";
                }}
              />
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
              <p role="alert" className="text-sm text-rose-700">
                {errorMessage}
              </p>
            ) : null}
          </div>
        </form>

        <footer className="flex shrink-0 justify-end gap-2 border-t border-zinc-200 bg-white px-5 py-4">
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
        </footer>
      </section>
    </div>
  );
}
