"use client";

import { useState } from "react";

import { formatSupabaseError } from "@/lib/supabase/errors";
import type {
  ApothecaryBulkUpdatePatch,
  ApothecaryOilRow,
  ApothecaryOilStatus,
} from "@/lib/supabase/types/apothecary";

const fieldClass =
  "w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm text-zinc-900 placeholder:text-stone-400 focus:border-stone-400 focus:outline-none";

function uniqueOptions(values: string[]) {
  return [...new Map(values.map((value) => [value.toLocaleLowerCase(), value])).values()];
}

function TagPicker({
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
      values.some((tag) => tag.toLowerCase() === value.toLowerCase())
        ? values.filter((tag) => tag.toLowerCase() !== value.toLowerCase())
        : [...values, value],
    );
  }

  function addCustom() {
    const value = custom.trim();
    if (value && !values.some((tag) => tag.toLowerCase() === value.toLowerCase())) {
      onChange([...values, value]);
    }
    setCustom("");
  }

  return (
    <fieldset className="rounded-xl border border-stone-200 bg-white p-3">
      <legend className="px-1 text-xs font-medium text-stone-700">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => toggle(option)}
            aria-pressed={values.some((tag) => tag.toLowerCase() === option.toLowerCase())}
            className={`rounded-full border px-2.5 py-1 text-[10px] transition ${
              values.some((tag) => tag.toLowerCase() === option.toLowerCase())
                ? "border-stone-800 bg-stone-800 text-white"
                : "border-stone-200 text-stone-600 hover:bg-stone-50"
            }`}
          >
            {option}
          </button>
        ))}
        {values
          .filter((value) => !options.some((option) => option.toLowerCase() === value.toLowerCase()))
          .map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => toggle(value)}
              aria-pressed="true"
              className="rounded-full border border-stone-800 bg-stone-800 px-2.5 py-1 text-[10px] text-white"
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
            addCustom();
          }
        }}
      >
        <input
          value={custom}
          onChange={(event) => setCustom(event.target.value)}
          placeholder={`Add custom ${label.toLowerCase()}`}
          className={`${fieldClass} py-2 text-xs`}
        />
        <button
          type="button"
          onClick={addCustom}
          disabled={!custom.trim()}
          className="rounded-lg border border-stone-200 px-3 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-40"
        >
          Add
        </button>
      </div>
    </fieldset>
  );
}

export function BulkEditOilsModal({
  selectedCount,
  existingBrands,
  sets: setOptions,
  moods: moodOptions,
  scentTypes: scentOptions,
  onClose,
  onSave,
}: {
  selectedCount: number;
  existingBrands: string[];
  sets: string[];
  moods: string[];
  scentTypes: string[];
  onClose: () => void;
  onSave: (patch: ApothecaryBulkUpdatePatch) => Promise<ApothecaryOilRow[]>;
}) {
  const [status, setStatus] = useState<ApothecaryOilStatus | "">("");
  const [applyBrand, setApplyBrand] = useState(false);
  const [brand, setBrand] = useState("");
  const [applyBottleSize, setApplyBottleSize] = useState(false);
  const [bottleSize, setBottleSize] = useState("");
  const [tagMode, setTagMode] = useState<"append" | "replace">("append");
  const [sets, setSets] = useState<string[]>([]);
  const [moods, setMoods] = useState<string[]>([]);
  const [scentTypes, setScentTypes] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasTags = sets.length > 0 || moods.length > 0 || scentTypes.length > 0;
  const setTagOptions = uniqueOptions(setOptions);
  const moodTagOptions = uniqueOptions([
    "Deep Focus",
    "Rainy Sunday",
    "Cozy Bakery",
    "Spa Reset",
    "Sleepy Cloud",
    "Fresh Morning",
    ...moodOptions,
  ]);
  const scentTagOptions = uniqueOptions([
    "Citrus",
    "Woody",
    "Herbal",
    "Floral",
    "Spicy",
    "Resinous",
    "Earthy",
    "Fresh",
    ...scentOptions,
  ]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!status && !applyBrand && !applyBottleSize && !hasTags) {
      setError("Choose at least one field to update.");
      return;
    }
    const patch: ApothecaryBulkUpdatePatch = {
      ...(status ? { status } : {}),
      ...(applyBrand ? { brand: brand.trim() || null } : {}),
      ...(applyBottleSize ? { bottle_size: bottleSize.trim() || null } : {}),
      ...(hasTags ? { tagMode, sets, moods, scent_types: scentTypes } : {}),
    };

    setLoading(true);
    setError(null);
    try {
      await onSave(patch);
      onClose();
    } catch (saveError) {
      setError(formatSupabaseError(saveError));
      setLoading(false);
    }
  }

  const brandListId = "apothecary-bulk-brands";

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-zinc-950/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="apothecary-bulk-edit-heading"
        className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-stone-200 bg-[#FAF8F5] p-5 shadow-2xl sm:rounded-3xl sm:p-7"
      >
        <header className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] tracking-[0.18em] text-stone-500 uppercase">
              Oil shelf updates
            </p>
            <h2
              id="apothecary-bulk-edit-heading"
              className="mt-1 font-serif text-2xl text-zinc-900"
            >
              Bulk Edit
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              {selectedCount} oils selected · blank or disabled fields stay unchanged.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close bulk edit dialog"
            onClick={onClose}
            disabled={loading}
            className="rounded-full px-3 py-1.5 text-sm text-stone-500 hover:bg-white disabled:opacity-40"
          >
            ×
          </button>
        </header>

        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <label className="block rounded-xl border border-stone-200 bg-white p-3">
            <span className="mb-1.5 block text-xs font-medium text-stone-700">Status</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as ApothecaryOilStatus | "")}
              className={fieldClass}
            >
              <option value="">No change</option>
              <option value="owned">Owned</option>
              <option value="wishlist">Wishlist</option>
            </select>
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block rounded-xl border border-stone-200 bg-white p-3">
              <span className="flex items-center gap-2 text-xs font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={applyBrand}
                  onChange={(event) => setApplyBrand(event.target.checked)}
                  className="size-4 accent-stone-800"
                />
                Update brand
              </span>
              <input
                list={brandListId}
                value={brand}
                onChange={(event) => setBrand(event.target.value)}
                disabled={!applyBrand}
                placeholder="No change"
                className={`${fieldClass} mt-2 disabled:bg-stone-50 disabled:text-stone-400`}
              />
              <datalist id={brandListId}>
                {existingBrands.map((value) => <option key={value} value={value} />)}
              </datalist>
            </label>
            <label className="block rounded-xl border border-stone-200 bg-white p-3">
              <span className="flex items-center gap-2 text-xs font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={applyBottleSize}
                  onChange={(event) => setApplyBottleSize(event.target.checked)}
                  className="size-4 accent-stone-800"
                />
                Update bottle size
              </span>
              <input
                value={bottleSize}
                onChange={(event) => setBottleSize(event.target.value)}
                disabled={!applyBottleSize}
                placeholder="e.g. 10ml, 30ml"
                className={`${fieldClass} mt-2 disabled:bg-stone-50 disabled:text-stone-400`}
              />
            </label>
          </div>

          <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-stone-700">Tag updates</p>
                <p className="mt-0.5 text-[10px] text-stone-500">
                  Empty tag groups are left unchanged.
                </p>
              </div>
              <div
                className="flex rounded-full bg-stone-100 p-1"
                role="group"
                aria-label="Tag update mode"
              >
                {([
                  ["append", "Append tags"],
                  ["replace", "Replace tags"],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setTagMode(value)}
                    aria-pressed={tagMode === value}
                    className={`rounded-full px-3 py-1.5 text-[10px] font-medium transition ${
                      tagMode === value
                        ? "bg-white text-zinc-900 shadow-xs"
                        : "text-stone-500 hover:text-stone-800"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <TagPicker
              label="Set(s)"
              values={sets}
              options={setTagOptions}
              onChange={setSets}
            />
            <TagPicker
              label="Mood"
              values={moods}
              options={moodTagOptions}
              onChange={setMoods}
            />
            <TagPicker
              label="Scent Type"
              values={scentTypes}
              options={scentTagOptions}
              onChange={setScentTypes}
            />
          </section>

          {error ? (
            <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">
              {error}
            </p>
          ) : null}

          <footer className="flex justify-end gap-2 border-t border-stone-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-full border border-stone-200 bg-white px-4 py-2 text-xs font-medium text-stone-600 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || selectedCount === 0}
              className="rounded-full bg-zinc-900 px-5 py-2 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              {loading ? "Updating…" : `Update ${selectedCount} oils`}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
