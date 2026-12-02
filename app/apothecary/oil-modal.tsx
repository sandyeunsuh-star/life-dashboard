"use client";

import imageCompression from "browser-image-compression";
import { ImagePlus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  apothecaryImageObjectPath,
  getApothecaryImagePublicUrl,
  uploadApothecaryImage,
} from "@/lib/supabase/storage/apothecary-images";
import {
  invokeFormSubmitHandler,
  useSaveKeyboardShortcut,
} from "@/lib/ui/use-save-keyboard-shortcut";
import type {
  ApothecaryOilInput,
  ApothecaryOilRow,
} from "@/lib/supabase/types/apothecary";

const MOOD_PRESETS = [
  "Deep Focus",
  "Rainy Sunday",
  "Cozy Bakery",
  "Spa Reset",
  "Sleepy Cloud",
  "Fresh Morning",
];
const SCENT_PRESETS = [
  "Citrus",
  "Woody",
  "Herbal",
  "Floral",
  "Spicy",
  "Resinous",
  "Earthy",
  "Fresh",
];

const fieldClass =
  "w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm text-zinc-900 placeholder:text-stone-400 focus:border-stone-400 focus:outline-none";

function TagSelector({
  label,
  values,
  options,
  onChange,
}: {
  label: string;
  values: string[];
  options: string[];
  onChange: (values: string[]) => void;
}) {
  const [custom, setCustom] = useState("");

  function toggle(value: string) {
    onChange(
      values.includes(value)
        ? values.filter((item) => item !== value)
        : [...values, value],
    );
  }

  function addCustom() {
    const value = custom.trim();
    if (value && !values.some((item) => item.toLowerCase() === value.toLowerCase())) {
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
            aria-pressed={values.includes(option)}
            className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
              values.includes(option)
                ? "border-stone-800 bg-stone-800 text-white"
                : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
            }`}
          >
            {option}
          </button>
        ))}
        {values
          .filter((value) => !options.includes(value))
          .map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => toggle(value)}
              aria-pressed="true"
              className="rounded-full border border-stone-800 bg-stone-800 px-2.5 py-1 text-[11px] text-white"
            >
              {value} ×
            </button>
          ))}
      </div>
      <div className="mt-2 flex gap-2" onKeyDown={(e)=>{if(e.key==="Enter"){e.preventDefault();addCustom();}}}>
        <input
          value={custom}
          onChange={(event) => setCustom(event.target.value)}
          placeholder={`Add a custom ${label.toLowerCase().replace(/s$/, "")}`}
          className={`${fieldClass} py-2 text-xs`}
        />
        <button
          type="button" onClick={addCustom}
          disabled={!custom.trim()}
          className="shrink-0 rounded-lg border border-stone-200 px-3 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-40"
        >
          Add
        </button>
      </div>
    </fieldset>
  );
}

export function ApothecaryOilModal({
  initial,
  existingBrands,
  existingSets,
  onClose,
  onSave,
}: {
  initial: ApothecaryOilRow | null;
  existingBrands: string[];
  existingSets: string[];
  onClose: () => void;
  onSave: (input: ApothecaryOilInput, id?: string) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [brand, setBrand] = useState(initial?.brand ?? "");
  const [status, setStatus] = useState<ApothecaryOilInput["status"]>(
    initial?.status ?? "owned",
  );
  const [noteTier, setNoteTier] =
    useState<ApothecaryOilInput["note_tier"]>(initial?.note_tier ?? null);
  const [sets, setSets] = useState(initial?.sets ?? []);
  const [moods, setMoods] = useState(initial?.moods ?? []);
  const [scentTypes, setScentTypes] = useState(initial?.scent_types ?? []);
  const [runningLow, setRunningLow] = useState(initial?.is_running_low ?? false);
  const [aromaNotes, setAromaNotes] = useState(initial?.aroma_notes ?? "");
  const photoInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const [imageUrl, setImageUrl] = useState(initial?.image_url ?? null);
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  async function preparePhoto(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/") && !/\.(heic|heif|jpg|jpeg|png|webp)$/i.test(file.name)) {
      setError("Choose an image file for the bottle photo.");
      return;
    }

    setProcessingPhoto(true);
    setError(null);
    try {
      let sourceFile = file;
      if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) {
        const { heicTo } = await import("heic-to");
        const jpegBlob = await heicTo({
          blob: file,
          type: "image/jpeg",
          quality: 0.9,
        });
        sourceFile = new File(
          [jpegBlob],
          file.name.replace(/\.(heic|heif)$/i, ".jpg"),
          { type: "image/jpeg" },
        );
      }

      const compressed = await imageCompression(sourceFile, {
        maxWidthOrHeight: 1200,
        maxSizeMB: 0.35,
        useWebWorker: false,
        fileType: "image/webp",
      });
      const webpFile = new File(
        [compressed],
        `apothecary-${crypto.randomUUID()}.webp`,
        { type: "image/webp" },
      );
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      const nextPreviewUrl = URL.createObjectURL(webpFile);
      previewUrlRef.current = nextPreviewUrl;
      setPreviewUrl(nextPreviewUrl);
      setPendingPhoto(webpFile);
    } catch (photoError) {
      setError(`Could not prepare ${file.name}: ${formatSupabaseError(photoError)}`);
    } finally {
      setProcessingPhoto(false);
    }
  }

  function removePhoto() {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    setPreviewUrl(null);
    setPendingPhoto(null);
    setImageUrl(null);
  }

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (saving) return;
    if (processingPhoto) {
      setError("Wait for the bottle photo to finish preparing.");
      return;
    }
    if (!name.trim()) {
      setError("Oil name is required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      let resolvedImageUrl = imageUrl?.trim() || null;
      if (pendingPhoto) {
        const supabase = createBrowserClientInstance();
        const { data: auth, error: authError } = await supabase.auth.getUser();
        if (authError || !auth.user) {
          throw new Error(formatSupabaseError(authError ?? "Not signed in."));
        }
        const objectPath = apothecaryImageObjectPath(
          auth.user.id,
          crypto.randomUUID(),
        );
        const upload = await uploadApothecaryImage(supabase, objectPath, pendingPhoto);
        if (upload.error) throw upload.error;
        resolvedImageUrl = getApothecaryImagePublicUrl(supabase, objectPath);
      }
      await onSave({
        name,
        brand,
        status,
        note_tier: noteTier,
        sets,
        moods,
        scent_types: scentTypes,
        is_running_low: runningLow,
        aroma_notes: aromaNotes,
        ownership_status: status,
        set_name: sets[0] ?? null,
        mood: moods[0] ?? null,
        scent_type: scentTypes[0] ?? null,
        bottle_size: initial?.bottle_size ?? null,
        catalog_number: initial?.catalog_number ?? null,
        set_count: initial?.set_count ?? null,
        image_url: resolvedImageUrl,
      }, initial?.id);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this oil.");
    } finally {
      setSaving(false);
    }
  }

  useSaveKeyboardShortcut(
    true,
    saving || processingPhoto,
    () => invokeFormSubmitHandler<HTMLFormElement>(submit),
  );

  const setOptions = [...new Set([...existingSets, ...sets])];
  const brandListId = "apothecary-brands";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="apothecary-oil-modal-title"
        className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-stone-200 bg-[#FAF8F5] p-5 shadow-2xl sm:rounded-3xl sm:p-7"
        onPaste={(event) => {
          const file =
            Array.from(event.clipboardData.items)
              .find((item) => item.type.startsWith("image/"))
              ?.getAsFile() ?? event.clipboardData.files[0];
          if (file) {
            event.preventDefault();
            void preparePhoto(file);
          }
        }}
      >
        <header className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] tracking-[0.18em] text-stone-500 uppercase">
              Essential oil shelf
            </p>
            <h2
              id="apothecary-oil-modal-title"
              className="mt-1 font-serif text-2xl text-zinc-900"
            >
              {initial ? "Edit oil" : "Add an oil"}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            disabled={saving}
            className="rounded-full px-3 py-1.5 text-sm text-stone-500 hover:bg-white"
          >
            ×
          </button>
        </header>

        <form className="space-y-4" onSubmit={(event) => void submit(event)}>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-stone-700">
              Oil name <span className="text-rose-700">*</span>
            </span>
            <input
              autoFocus
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Bergamot"
              className={fieldClass}
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-stone-700">
                Brand
              </span>
              <input
                list={brandListId}
                value={brand}
                onChange={(event) => setBrand(event.target.value)}
                placeholder="Plant Therapy"
                className={fieldClass}
              />
              <datalist id={brandListId}>
                {existingBrands.map((value) => <option key={value} value={value} />)}
              </datalist>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-stone-700">
                Shelf status
              </span>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value as ApothecaryOilInput["status"])}
                className={fieldClass}
              >
                <option value="owned">Owned</option>
                <option value="wishlist">Wishlist</option>
              </select>
            </label>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-stone-700">
              Note tier
            </span>
            <select
              value={noteTier ?? ""}
              onChange={(event) =>
                setNoteTier(
                  (event.target.value || null) as ApothecaryOilInput["note_tier"],
                )
              }
              className={fieldClass}
            >
              <option value="">Not set</option>
              <option value="Top">Top note</option>
              <option value="Middle">Middle note</option>
              <option value="Base">Base note</option>
            </select>
          </label>

          <TagSelector
            label="Set(s)"
            values={sets}
            options={setOptions}
            onChange={setSets}
          />
          <TagSelector
            label="Mood(s)"
            values={moods}
            options={MOOD_PRESETS}
            onChange={setMoods}
          />
          <TagSelector
            label="Scent type(s)"
            values={scentTypes}
            options={SCENT_PRESETS}
            onChange={setScentTypes}
          />

          <section aria-label="Bottle photo" className="space-y-2">
            <div>
              <p className="text-xs font-medium text-stone-700">Bottle Photo (optional)</p>
              <p className="mt-1 text-[11px] text-stone-500">
                Click, drop, or paste a bottle image.
              </p>
            </div>
            <div
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                void preparePhoto(event.dataTransfer.files?.[0]);
              }}
              className="relative rounded-xl border border-dashed border-stone-300 bg-white p-3 transition hover:border-stone-400"
            >
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*,.heic,.heif"
                className="sr-only"
                onChange={(event) => {
                  void preparePhoto(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              {previewUrl || imageUrl ? (
                <div className="relative">
                  <img
                    src={previewUrl ?? imageUrl ?? ""}
                    alt={`${name || "Oil"} bottle`}
                    loading="lazy"
                    className="h-40 w-full rounded-lg bg-stone-50 object-contain"
                  />
                  <button
                    type="button"
                    onClick={removePhoto}
                    aria-label="Remove bottle photo"
                    disabled={saving || processingPhoto}
                    className="absolute right-2 top-2 rounded-full bg-white/95 p-2 text-stone-500 shadow-sm hover:text-rose-700 disabled:opacity-50"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                </div>
              ) : null}
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                disabled={saving || processingPhoto}
                className="mt-2 flex min-h-14 w-full items-center justify-center gap-2 rounded-lg px-3 py-3 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-50"
              >
                <ImagePlus className="size-4" aria-hidden />
                {processingPhoto
                  ? "Preparing photo…"
                  : previewUrl || imageUrl
                    ? "Replace bottle photo"
                    : "Choose image or drop it here"}
              </button>
              <p className="text-center text-[10px] text-stone-400">
                {processingPhoto ? "Converting and compressing…" : "HEIC, HEIF, JPEG, PNG, or WebP · Cmd/Ctrl + V"}
              </p>
            </div>
          </section>

          <label className="flex items-center gap-2.5 rounded-xl border border-stone-200 bg-white px-3 py-3 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={runningLow}
              disabled={status !== "owned"}
              onChange={(event) => setRunningLow(event.target.checked)}
              className="size-4 accent-stone-800"
            />
            Running low
            {status !== "owned" ? (
              <span className="ml-auto text-[11px] text-stone-400">Owned oils only</span>
            ) : null}
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-stone-700">
              Tasting / aroma notes
            </span>
            <textarea
              value={aromaNotes}
              onChange={(event) => setAromaNotes(event.target.value)}
              rows={3}
              placeholder="Bright peel, soft and floral, grounding dry-down…"
              className={`${fieldClass} resize-y leading-relaxed`}
            />
          </label>

          {error ? (
            <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">
              {error}
            </p>
          ) : null}

          <footer className="flex justify-end gap-2 border-t border-stone-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-full border border-stone-200 bg-white px-4 py-2 text-xs font-medium text-stone-600 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="rounded-full bg-zinc-900 px-5 py-2 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save oil"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
