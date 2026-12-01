"use client";

import { X } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";

import { NaturalDyePhotoField } from "@/app/creative-room/natural-dye-photo-field";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  createNaturalDyeBatch,
  updateNaturalDyeBatch,
} from "@/lib/supabase/queries/natural-dye";
import { uploadNaturalDyeImageFromFile } from "@/lib/supabase/storage/natural-dye-images";
import type {
  NaturalDyeBatchInput,
  NaturalDyeBatchRow,
  NaturalDyeFiberType,
  NaturalDyeModifierType,
  NaturalDyeMordantType,
} from "@/lib/supabase/types/natural-dye";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import { useSaveKeyboardShortcut } from "@/lib/ui/use-save-keyboard-shortcut";

export type NaturalDyeModalValues = {
  title: string;
  dye_source: string;
  dye_form: string;
  fiber_type: NaturalDyeFiberType;
  wof_grams: string;
  mordant_pct: string;
  mordant_type: NaturalDyeMordantType;
  cream_of_tartar_pct: string;
  dye_pct: string;
  modifier_pct: string;
  modifier_type: NaturalDyeModifierType;
  swatch_hex: string;
  batch_date: string;
  vat_notes: string;
  photo_url: string | null;
  photo_file: File | null;
};

type NaturalDyeModalProps = {
  mode: "create" | "edit";
  initialValues: NaturalDyeModalValues;
  batchId?: string;
  onClose: () => void;
  onSaved: (batch: NaturalDyeBatchRow) => void;
};

const FIBER_TYPES: NaturalDyeFiberType[] = [
  "Wool",
  "Silk",
  "Cotton",
  "Linen",
  "Alpaca",
  "Blend",
];
const MORDANT_TYPES: NaturalDyeMordantType[] = [
  "Alum",
  "Alum + Cream of Tartar",
  "Soy Milk",
  "Tannin + Alum",
  "None",
];
const MODIFIER_TYPES: NaturalDyeModifierType[] = [
  "None",
  "Iron (Afterbath)",
  "Citric Acid",
  "Soda Ash",
];

function gramReadout(wof: string, percent: string) {
  const wofValue = Number(wof);
  const percentValue = percent.trim() ? Number(percent) : 0;
  if (
    !wof.trim() ||
    !Number.isFinite(wofValue) ||
    !Number.isFinite(percentValue)
  ) {
    return "—";
  }
  return `${((wofValue * percentValue) / 100).toFixed(1)}g`;
}

function NumberWithGrams({
  label,
  value,
  onChange,
  wof,
  suffix = "%",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  wof: string;
  suffix?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-zinc-700">
        {label}
      </span>
      <span className="flex items-center gap-2">
        <span className="relative min-w-0 flex-1">
          <input
            type="text"
            inputMode="decimal"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 pr-8 text-sm text-zinc-900 focus:border-zinc-400 focus:outline-none"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
            {suffix}
          </span>
        </span>
        <span className="min-w-16 text-right text-xs text-zinc-500">
          {gramReadout(wof, value)}
        </span>
      </span>
    </label>
  );
}

export function naturalDyeValuesFromBatch(
  batch: NaturalDyeBatchRow,
): NaturalDyeModalValues {
  return {
    title: batch.title,
    dye_source: batch.dye_source,
    dye_form: batch.dye_form,
    fiber_type: batch.fiber_type,
    wof_grams: String(batch.wof_grams),
    mordant_pct: String(batch.mordant_pct),
    mordant_type: batch.mordant_type,
    cream_of_tartar_pct: String(batch.cream_of_tartar_pct),
    dye_pct: String(batch.dye_pct),
    modifier_pct: String(batch.modifier_pct),
    modifier_type: batch.modifier_type,
    swatch_hex: batch.swatch_hex,
    batch_date: batch.batch_date,
    vat_notes: batch.vat_notes ?? "",
    photo_url: batch.photo_url,
    photo_file: null,
  };
}

export function NaturalDyeModal({
  mode,
  initialValues,
  batchId,
  onClose,
  onSaved,
}: NaturalDyeModalProps) {
  const [values, setValues] = useState(initialValues);
  const [saving, setSaving] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update<Key extends keyof NaturalDyeModalValues>(
    key: Key,
    value: NaturalDyeModalValues[Key],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  const handleSave = useCallback(async () => {
    const wof = Number(values.wof_grams);
    const mordant = values.mordant_pct.trim()
      ? Number(values.mordant_pct)
      : 0;
    const cream = values.cream_of_tartar_pct.trim()
      ? Number(values.cream_of_tartar_pct)
      : 0;
    const dye = values.dye_pct.trim() ? Number(values.dye_pct) : 0;
    const modifier = values.modifier_pct.trim()
      ? Number(values.modifier_pct)
      : 0;
    const percentages = [mordant, cream, dye, modifier];
    if (
      !values.title.trim() ||
      !values.dye_source.trim() ||
      !values.batch_date ||
      !Number.isFinite(wof) ||
      wof <= 0 ||
      percentages.some((value) => !Number.isFinite(value) || value < 0) ||
      !/^#[0-9a-f]{6}$/i.test(values.swatch_hex)
    ) {
      setError("Enter a title, dye source, date, valid WOF, and non-negative percentages.");
      return;
    }

    setSaving(true);
    setError(null);
    const supabase = createBrowserClientInstance();
    let photoUrl = values.photo_url;

    if (values.photo_file) {
      const { user, error: authError } = await requireAuthUser(supabase);
      if (authError || !user) {
        setSaving(false);
        setError(formatSupabaseError(authError ?? "Not signed in."));
        return;
      }
      const upload = await uploadNaturalDyeImageFromFile(
        supabase,
        user.id,
        values.photo_file,
      );
      if (upload.error || !upload.publicUrl) {
        setSaving(false);
        setError(
          formatSupabaseError(upload.error ?? "Could not upload the skein photo."),
        );
        return;
      }
      photoUrl = upload.publicUrl;
    }

    const input: NaturalDyeBatchInput = {
      title: values.title,
      dye_source: values.dye_source,
      dye_form: values.dye_form,
      fiber_type: values.fiber_type,
      wof_grams: wof,
      mordant_pct: mordant,
      mordant_type: values.mordant_type,
      cream_of_tartar_pct: cream,
      dye_pct: dye,
      modifier_pct: modifier,
      modifier_type: values.modifier_type,
      swatch_hex: values.swatch_hex,
      batch_date: values.batch_date,
      vat_notes: values.vat_notes,
      photo_url: photoUrl,
    };

    const result =
      mode === "edit" && batchId
        ? await updateNaturalDyeBatch(supabase, batchId, input)
        : await createNaturalDyeBatch(supabase, input);
    setSaving(false);
    if (result.error || !result.data) {
      setError(
        formatSupabaseError(result.error ?? "Could not save this dye batch."),
      );
      return;
    }
    onSaved(result.data);
  }, [batchId, mode, onSaved, values]);

  useSaveKeyboardShortcut(true, saving || processingPhoto, handleSave);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void handleSave();
  }

  const inputClass =
    "w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none";

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/35 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (
          event.target === event.currentTarget &&
          !saving &&
          !processingPhoto
        ) {
          onClose();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="natural-dye-modal-title"
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-2xl"
      >
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-zinc-200 bg-white/95 px-5 py-4 backdrop-blur sm:px-6">
          <div>
            <p className="font-mono text-[9px] tracking-[0.18em] text-zinc-500 uppercase">
              Natural Dye Studio
            </p>
            <h2
              id="natural-dye-modal-title"
              className="mt-1 font-serif text-2xl font-medium text-zinc-900"
            >
              {mode === "edit" ? "Edit Dye Batch" : "New Dye Batch"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving || processingPhoto}
            aria-label="Close dye batch modal"
            className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-40"
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>

        <form onSubmit={submit} className="space-y-4 px-5 py-5 sm:px-6">
          {error ? (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {error}
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-zinc-700">
                Batch title
              </span>
              <input
                value={values.title}
                onChange={(event) => update("title", event.target.value)}
                placeholder="First marigold bath"
                className={inputClass}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-zinc-700">
                Dye source
              </span>
              <input
                value={values.dye_source}
                onChange={(event) => update("dye_source", event.target.value)}
                placeholder="Marigold"
                className={inputClass}
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-zinc-700">
                Fiber type
              </span>
              <select
                value={values.fiber_type}
                onChange={(event) =>
                  update("fiber_type", event.target.value as NaturalDyeFiberType)
                }
                className={inputClass}
              >
                {FIBER_TYPES.map((fiber) => (
                  <option key={fiber}>{fiber}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-zinc-700">
                Batch date
              </span>
              <input
                type="date"
                value={values.batch_date}
                onChange={(event) => update("batch_date", event.target.value)}
                className={inputClass}
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-zinc-700">
                Dyestuff form
              </span>
              <select
                value={values.dye_form}
                onChange={(event) => update("dye_form", event.target.value)}
                className={inputClass}
              >
                <option>Extract</option>
                <option>Dried</option>
                <option>Fresh/Heavy</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-zinc-700">
                Dry fiber weight (WOF)
              </span>
              <span className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  value={values.wof_grams}
                  onChange={(event) => update("wof_grams", event.target.value)}
                  className={inputClass}
                />
                <span className="text-xs text-zinc-500">g</span>
              </span>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <NumberWithGrams
              label="Mordant % WOF"
              value={values.mordant_pct}
              onChange={(value) => update("mordant_pct", value)}
              wof={values.wof_grams}
            />
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-zinc-700">
                Mordant type
              </span>
              <select
                value={values.mordant_type}
                onChange={(event) =>
                  update(
                    "mordant_type",
                    event.target.value as NaturalDyeMordantType,
                  )
                }
                className={inputClass}
              >
                {MORDANT_TYPES.map((mordant) => (
                  <option key={mordant}>{mordant}</option>
                ))}
              </select>
            </label>
            <NumberWithGrams
              label="Cream of Tartar % WOF"
              value={values.cream_of_tartar_pct}
              onChange={(value) => update("cream_of_tartar_pct", value)}
              wof={values.wof_grams}
            />
            <NumberWithGrams
              label="Dyestuff % WOF"
              value={values.dye_pct}
              onChange={(value) => update("dye_pct", value)}
              wof={values.wof_grams}
            />
            <NumberWithGrams
              label="Modifier % WOF"
              value={values.modifier_pct}
              onChange={(value) => update("modifier_pct", value)}
              wof={values.wof_grams}
            />
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-zinc-700">
                Modifier type
              </span>
              <select
                value={values.modifier_type}
                onChange={(event) =>
                  update(
                    "modifier_type",
                    event.target.value as NaturalDyeModifierType,
                  )
                }
                className={inputClass}
              >
                {MODIFIER_TYPES.map((modifier) => (
                  <option key={modifier}>{modifier}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-zinc-700">
              Swatch color
            </span>
            <span className="flex items-center gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2">
              <input
                type="color"
                value={values.swatch_hex}
                onChange={(event) => update("swatch_hex", event.target.value)}
                aria-label="Batch swatch color"
                className="size-8 cursor-pointer rounded-md border border-zinc-200 bg-white p-0.5"
              />
              <span className="font-mono text-xs tracking-wide text-zinc-600">
                {values.swatch_hex.toUpperCase()}
              </span>
            </span>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-zinc-700">
              Vat &amp; exhaust notes
            </span>
            <textarea
              value={values.vat_notes}
              onChange={(event) => update("vat_notes", event.target.value)}
              rows={3}
              placeholder="Temperature, time, pH, exhaust bath observations..."
              className={`${inputClass} resize-y`}
            />
          </label>

          <NaturalDyePhotoField
            active
            photoUrl={values.photo_url}
            onPhotoUrlChange={(url) => update("photo_url", url)}
            onPhotoFileChange={(file) => update("photo_file", file)}
            onProcessingChange={setProcessingPhoto}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4">
            <p className="text-[10px] text-zinc-500">
              ⌘S / Ctrl+S or ⌘↵ / Ctrl+↵ to save
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving || processingPhoto}
                className="rounded-full border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-50 disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || processingPhoto}
                className="rounded-full bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save Batch"}
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
