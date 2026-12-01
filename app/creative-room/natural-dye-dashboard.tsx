"use client";

import {
  Copy,
  FlaskConical,
  Grid2X2,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import { useMemo, useState } from "react";

import {
  NaturalDyeModal,
  naturalDyeValuesFromBatch,
  type NaturalDyeModalValues,
} from "@/app/creative-room/natural-dye-modal";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { deleteNaturalDyeBatch } from "@/lib/supabase/queries/natural-dye";
import type {
  NaturalDyeBatchRow,
  NaturalDyeFiberType,
  NaturalDyeModifierType,
  NaturalDyeMordantType,
} from "@/lib/supabase/types/natural-dye";

const FIBER_TYPES: NaturalDyeFiberType[] = [
  "Wool",
  "Silk",
  "Cotton",
  "Linen",
  "Alpaca",
  "Blend",
];
const MODIFIER_TYPES: NaturalDyeModifierType[] = [
  "None",
  "Iron (Afterbath)",
  "Citric Acid",
  "Soda Ash",
];

type ModalState = {
  mode: "create" | "edit";
  batchId?: string;
  initialValues: NaturalDyeModalValues;
};

function localDateKey() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

function calculateGrams(wof: string, percent: string) {
  const weight = Number(wof);
  const pct = percent.trim() ? Number(percent) : 0;
  if (
    !wof.trim() ||
    !Number.isFinite(weight) ||
    !Number.isFinite(pct)
  ) {
    return null;
  }
  return Math.round(((weight * pct) / 100) * 10) / 10;
}

function displayGrams(value: number | null) {
  return value === null ? "—" : `${value.toFixed(1)}g`;
}

function formulaSummary(batch: NaturalDyeBatchRow) {
  const chunks = [
    `${batch.wof_grams}g ${batch.fiber_type}`,
    `${batch.mordant_pct}% ${batch.mordant_type} (${displayGrams(calculateGrams(String(batch.wof_grams), String(batch.mordant_pct)))})`,
  ];
  if (batch.cream_of_tartar_pct > 0) {
    chunks.push(
      `${batch.cream_of_tartar_pct}% Cream of Tartar (${displayGrams(calculateGrams(String(batch.wof_grams), String(batch.cream_of_tartar_pct)))})`,
    );
  }
  chunks.push(
    `${batch.dye_pct}% ${batch.dye_form} ${batch.dye_source} (${displayGrams(calculateGrams(String(batch.wof_grams), String(batch.dye_pct)))})`,
  );
  if (batch.modifier_type !== "None" && batch.modifier_pct > 0) {
    chunks.push(
      `${batch.modifier_type.replace(" (Afterbath)", "")} ${batch.modifier_pct}% (${displayGrams(calculateGrams(String(batch.wof_grams), String(batch.modifier_pct)))})`,
    );
  }
  return chunks.join(" · ");
}

function displayBatchDate(date: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

function emptyModalValues(): NaturalDyeModalValues {
  return {
    title: "",
    dye_source: "",
    dye_form: "Dried",
    fiber_type: "Wool",
    wof_grams: "100",
    mordant_pct: "15",
    mordant_type: "Alum",
    cream_of_tartar_pct: "0",
    dye_pct: "50",
    modifier_pct: "0",
    modifier_type: "None",
    swatch_hex: "#A98765",
    batch_date: localDateKey(),
    vat_notes: "",
    photo_url: null,
    photo_file: null,
  };
}

function gramCard(label: string, grams: number | null) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white px-3 py-2.5">
      <p className="text-[10px] font-medium tracking-wide text-zinc-500 uppercase">
        {label}
      </p>
      <p className="mt-1 font-mono text-lg font-medium text-zinc-900">
        {displayGrams(grams)}
      </p>
    </div>
  );
}

function NaturalDyeBatchCard({
  batch,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  batch: NaturalDyeBatchRow;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs">
      <div className="relative h-40 overflow-hidden">
        {batch.photo_url ? (
          <Image
            src={batch.photo_url}
            alt={`${batch.title} skein`}
            fill
            unoptimized
            loading="lazy"
            sizes="(max-width: 640px) 100vw, 50vw"
            className="object-cover"
          />
        ) : (
          <div
            className="h-full w-full"
            style={{ backgroundColor: batch.swatch_hex }}
          />
        )}
        {batch.photo_url ? (
          <span
            aria-label={`Swatch ${batch.swatch_hex}`}
            title={`Swatch ${batch.swatch_hex}`}
            className="absolute left-3 top-3 size-8 rounded-lg border-2 border-white shadow-md"
            style={{ backgroundColor: batch.swatch_hex }}
          />
        ) : null}
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-zinc-950/65 to-transparent px-3 pb-3 pt-10">
          <span className="rounded-full border border-white/50 bg-white/90 px-2.5 py-1 font-mono text-[10px] font-medium tracking-wide text-zinc-800">
            {batch.swatch_hex.toUpperCase()}
          </span>
          <span className="text-[11px] font-medium text-white">
            {displayBatchDate(batch.batch_date)}
          </span>
        </div>
      </div>

      <div className="space-y-3 p-4">
        <div>
          <h3 className="font-serif text-xl font-medium leading-snug text-zinc-900">
            {batch.title}
          </h3>
          <p className="mt-0.5 text-sm text-zinc-600">{batch.dye_source}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-[10px] font-medium text-zinc-600">
              {batch.fiber_type}
            </span>
            <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-[10px] font-medium text-zinc-600">
              {batch.dye_form}
            </span>
            {batch.modifier_type !== "None" ? (
              <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-[10px] font-medium text-zinc-600">
                {batch.modifier_type}
              </span>
            ) : null}
          </div>
        </div>

        <p className="rounded-xl bg-zinc-50 px-3 py-2 text-xs leading-relaxed text-zinc-700">
          {formulaSummary(batch)}
        </p>
        {batch.vat_notes ? (
          <p className="line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-zinc-500">
            {batch.vat_notes}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-1.5 border-t border-zinc-100 pt-3">
          <button
            type="button"
            onClick={onDuplicate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50"
          >
            <Copy className="size-3" aria-hidden />
            Duplicate Batch
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50"
          >
            <Pencil className="size-3" aria-hidden />
            Edit
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete ${batch.title}`}
            className="ml-auto rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-50 hover:text-red-600"
          >
            <Trash2 className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    </article>
  );
}

export function NaturalDyeDashboard({
  initialBatches,
}: {
  initialBatches: NaturalDyeBatchRow[];
}) {
  const [batches, setBatches] = useState(initialBatches);
  const [wofText, setWofText] = useState("100");
  const [fiberType, setFiberType] = useState<NaturalDyeFiberType>("Wool");
  const [mordantPct, setMordantPct] = useState("15");
  const [mordantType, setMordantType] =
    useState<NaturalDyeMordantType>("Alum + Cream of Tartar");
  const [creamPct, setCreamPct] = useState("6");
  const [dyePct, setDyePct] = useState("50");
  const [dyeForm, setDyeForm] = useState("Dried");
  const [dyeSource, setDyeSource] = useState("Marigold");
  const [modifierPct, setModifierPct] = useState("0");
  const [modifierType, setModifierType] =
    useState<NaturalDyeModifierType>("None");
  const [query, setQuery] = useState("");
  const [fiberFilter, setFiberFilter] = useState("All");
  const [modifierFilter, setModifierFilter] = useState("All");
  const [view, setView] = useState<"grid" | "table">("grid");
  const [modal, setModal] = useState<ModalState | null>(null);
  const [savingDeleteId, setSavingDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    message: string;
    error: boolean;
  } | null>(null);

  const wofValue = Number(wofText);
  const validWof = wofText.trim() !== "" && Number.isFinite(wofValue) && wofValue > 0;
  const grams = {
    mordant: calculateGrams(wofText, mordantPct),
    cream: calculateGrams(wofText, creamPct),
    dye: calculateGrams(wofText, dyePct),
    modifier: calculateGrams(wofText, modifierPct),
  };

  const filteredBatches = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return batches.filter((batch) => {
      const matchesSearch =
        !needle ||
        batch.title.toLocaleLowerCase().includes(needle) ||
        batch.dye_source.toLocaleLowerCase().includes(needle);
      const matchesFiber =
        fiberFilter === "All" || batch.fiber_type === fiberFilter;
      const matchesModifier =
        modifierFilter === "All" || batch.modifier_type === modifierFilter;
      return matchesSearch && matchesFiber && matchesModifier;
    });
  }, [batches, fiberFilter, modifierFilter, query]);

  function showFeedback(message: string, error = false) {
    setFeedback({ message, error });
  }

  function makeRecipeModalValues(): NaturalDyeModalValues {
    return {
      title: dyeSource.trim() ? `${dyeSource.trim()} dye batch` : "",
      dye_source: dyeSource,
      dye_form: dyeForm,
      fiber_type: fiberType,
      wof_grams: wofText,
      mordant_pct: mordantPct || "0",
      mordant_type: mordantType,
      cream_of_tartar_pct: creamPct || "0",
      dye_pct: dyePct || "0",
      modifier_pct: modifierPct || "0",
      modifier_type: modifierType,
      swatch_hex: "#A98765",
      batch_date: localDateKey(),
      vat_notes: "",
      photo_url: null,
      photo_file: null,
    };
  }

  function openCreate(initialValues = emptyModalValues()) {
    setModal({
      mode: "create",
      initialValues,
    });
  }

  function openEdit(batch: NaturalDyeBatchRow) {
    setModal({
      mode: "edit",
      batchId: batch.id,
      initialValues: naturalDyeValuesFromBatch(batch),
    });
  }

  function duplicateBatch(batch: NaturalDyeBatchRow) {
    const initialValues = naturalDyeValuesFromBatch(batch);
    initialValues.title = `${batch.title} · Dip 2`;
    initialValues.batch_date = localDateKey();
    initialValues.vat_notes = "";
    setModal({
      mode: "create",
      initialValues,
    });
  }

  function updateFiber(value: NaturalDyeFiberType) {
    setFiberType(value);
    if (value === "Wool") {
      setMordantPct("15");
      setMordantType("Alum + Cream of Tartar");
      setCreamPct("6");
      setModifierType("None");
      setModifierPct("0");
    } else if (value === "Cotton" || value === "Linen") {
      setMordantPct("15");
      setMordantType("Tannin + Alum");
      setCreamPct("0");
      setModifierType("Soda Ash");
      setModifierPct("2");
    } else {
      setMordantPct("15");
      setMordantType("Alum");
      setCreamPct("0");
      setModifierType("None");
      setModifierPct("0");
    }
  }

  function updateMordant(value: NaturalDyeMordantType) {
    setMordantType(value);
    if (value === "None") {
      setMordantPct("0");
      setCreamPct("0");
    } else {
      if (!mordantPct.trim() || Number(mordantPct) === 0) setMordantPct("15");
      setCreamPct(
        value === "Alum + Cream of Tartar" && Number(creamPct) === 0
          ? "6"
          : value === "Alum + Cream of Tartar"
            ? creamPct
            : "0",
      );
    }
  }

  function updateModifier(value: NaturalDyeModifierType) {
    setModifierType(value);
    if (value === "Iron (Afterbath)") setModifierPct("1.5");
    else if (value === "None") setModifierPct("0");
  }

  async function deleteBatch(batch: NaturalDyeBatchRow) {
    const previous = batches;
    setBatches((current) => current.filter((item) => item.id !== batch.id));
    setSavingDeleteId(batch.id);
    setFeedback(null);
    const result = await deleteNaturalDyeBatch(
      createBrowserClientInstance(),
      batch.id,
    );
    setSavingDeleteId(null);
    if (result.error) {
      setBatches(previous);
      showFeedback(formatSupabaseError(result.error), true);
      return;
    }
    showFeedback("Dye batch deleted.");
  }

  function batchSaved(batch: NaturalDyeBatchRow) {
    setBatches((current) => {
      const withoutSaved = current.filter((item) => item.id !== batch.id);
      return [batch, ...withoutSaved].sort((a, b) =>
        b.batch_date.localeCompare(a.batch_date),
      );
    });
    setModal(null);
    showFeedback("Dye batch saved.");
  }

  const inputClass =
    "w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none";

  return (
    <div className="space-y-8 text-zinc-900">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 pb-6">
        <div>
          <p className="font-mono text-[10px] tracking-[0.2em] text-zinc-500 uppercase">
            Creative Room · Natural Fibers
          </p>
          <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight sm:text-4xl">
            Natural Dye Studio
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600">
            Keep the recipes, colors, and small discoveries from every dye vat.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openCreate()}
          className="inline-flex items-center gap-2 rounded-full bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-700"
        >
          <Plus className="size-3.5" aria-hidden />
          New Dye Batch
        </button>
      </header>

      {feedback ? (
        <p
          role={feedback.error ? "alert" : "status"}
          className={`rounded-xl border px-3 py-2 text-sm ${
            feedback.error
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-zinc-200 bg-white text-zinc-600"
          }`}
        >
          {feedback.message}
        </p>
      ) : null}

      <section
        aria-labelledby="wof-heading"
        className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="mb-5 flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700">
            <FlaskConical className="size-5" aria-hidden />
          </span>
          <div>
            <h2
              id="wof-heading"
              className="font-serif text-2xl font-medium tracking-tight"
            >
              WOF Recipe Calculator
            </h2>
            <p className="mt-1 text-sm text-zinc-600">
              Enter dry fiber weight to calculate exact recipe weights.
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-zinc-700">
              Dry fiber weight (WOF)
            </span>
            <span className="flex items-center gap-2">
              <input
                type="text"
                inputMode="decimal"
                value={wofText}
                onChange={(event) => setWofText(event.target.value)}
                placeholder="100"
                className={inputClass}
              />
              <span className="text-xs text-zinc-500">g</span>
            </span>
            <span className="mt-2 flex flex-wrap gap-1.5">
              {[50, 100, 200, 500].map((weight) => (
                <button
                  key={weight}
                  type="button"
                  onClick={() => setWofText(String(weight))}
                  className={`rounded-full border px-2 py-1 text-[10px] transition ${
                    wofText === String(weight)
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-200 text-zinc-500 hover:bg-zinc-50"
                  }`}
                >
                  {weight}g
                </button>
              ))}
            </span>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-zinc-700">
              Fiber type
            </span>
            <select
              value={fiberType}
              onChange={(event) =>
                updateFiber(event.target.value as NaturalDyeFiberType)
              }
              className={inputClass}
            >
              {FIBER_TYPES.map((fiber) => (
                <option key={fiber}>{fiber}</option>
              ))}
            </select>
            <span className="mt-2 block text-[10px] leading-relaxed text-zinc-500">
              {fiberType === "Wool"
                ? "Suggested: 15% Alum + 6% Cream of Tartar."
                : fiberType === "Cotton" || fiberType === "Linen"
                  ? "Suggested: 15% Tannin + Alum, followed by 2% Soda Ash."
                  : "Suggested mordant: 15% Alum."}
            </span>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-zinc-700">
              Dye source
            </span>
            <input
              value={dyeSource}
              onChange={(event) => setDyeSource(event.target.value)}
              placeholder="Marigold, walnut, madder…"
              className={inputClass}
            />
            <select
              value={dyeForm}
              onChange={(event) => {
                setDyeForm(event.target.value);
                setDyePct(
                  event.target.value === "Extract"
                    ? "10"
                    : event.target.value === "Fresh/Heavy"
                      ? "100"
                      : "50",
                );
              }}
              aria-label="Dyestuff form"
              className={`${inputClass} mt-2`}
            >
              <option>Extract</option>
              <option>Dried</option>
              <option>Fresh/Heavy</option>
            </select>
          </label>

          <div className="block">
            <label
              htmlFor="calculator-mordant-type"
              className="mb-1.5 block text-xs font-medium text-zinc-700"
            >
              Mordant type
            </label>
            <select
              id="calculator-mordant-type"
              value={mordantType}
              onChange={(event) =>
                updateMordant(event.target.value as NaturalDyeMordantType)
              }
              className={inputClass}
            >
              <option>Alum</option>
              <option>Alum + Cream of Tartar</option>
              <option>Soy Milk</option>
              <option>Tannin + Alum</option>
              <option>None</option>
            </select>
            <label className="mt-2 flex items-center gap-2 text-[10px] text-zinc-500">
              <input
                type="text"
                inputMode="decimal"
                value={mordantPct}
                onChange={(event) => setMordantPct(event.target.value)}
                aria-label="Mordant percentage of WOF"
                className="w-16 rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-900"
              />
              % WOF
              <span>{displayGrams(grams.mordant)}</span>
            </label>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-700">
                Cream of Tartar % WOF
              </span>
              <span className="text-[10px] text-zinc-500">
                {displayGrams(grams.cream)}
              </span>
            </div>
            <input
              type="text"
              inputMode="decimal"
              value={creamPct}
              onChange={(event) => setCreamPct(event.target.value)}
              aria-label="Cream of Tartar percentage of WOF"
              className={`${inputClass} mt-2`}
            />
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-700">
                Dyestuff % WOF
              </span>
              <span className="text-[10px] text-zinc-500">
                {displayGrams(grams.dye)}
              </span>
            </div>
            <input
              type="text"
              inputMode="decimal"
              value={dyePct}
              onChange={(event) => setDyePct(event.target.value)}
              aria-label="Dyestuff percentage of WOF"
              className={`${inputClass} mt-2`}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[
                { label: "10% Extract", value: "10", form: "Extract" },
                { label: "50% Dried", value: "50", form: "Dried" },
                {
                  label: "100% Fresh/Heavy",
                  value: "100",
                  form: "Fresh/Heavy",
                },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setDyePct(preset.value);
                    setDyeForm(preset.form);
                  }}
                  className="rounded-full border border-zinc-200 bg-white px-2 py-1 text-[10px] text-zinc-500 hover:text-zinc-900"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="natural-dye-modifier-type"
                className="text-xs font-medium text-zinc-700"
              >
                Modifier
              </label>
              <span className="text-[10px] text-zinc-500">
                {displayGrams(grams.modifier)}
              </span>
            </div>
            <select
              id="natural-dye-modifier-type"
              value={modifierType}
              onChange={(event) =>
                updateModifier(event.target.value as NaturalDyeModifierType)
              }
              className={`${inputClass} mt-2`}
            >
              {MODIFIER_TYPES.map((modifier) => (
                <option key={modifier}>{modifier}</option>
              ))}
            </select>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="text"
                inputMode="decimal"
                value={modifierPct}
                onChange={(event) => setModifierPct(event.target.value)}
                aria-label="Modifier percentage of WOF"
                className="w-20 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900"
              />
              <span className="text-[10px] text-zinc-500">% WOF</span>
              {modifierType === "Iron (Afterbath)" ? (
                <span className="text-[10px] text-zinc-500">1–2% typical</span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {gramCard(
            "Mordant",
            calculateGrams(wofText, mordantPct || "0"),
          )}
          {gramCard(
            "Cream of Tartar",
            calculateGrams(wofText, creamPct || "0"),
          )}
          {gramCard("Dyestuff", calculateGrams(wofText, dyePct || "0"))}
          {gramCard(
            "Modifier",
            calculateGrams(wofText, modifierPct || "0"),
          )}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[10px] text-zinc-500">
            Gram amounts are rounded to the nearest 0.1g.
          </p>
          <button
            type="button"
            onClick={() => openCreate(makeRecipeModalValues())}
            disabled={!validWof}
            className="rounded-full bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-700 disabled:opacity-40"
          >
            Save Recipe to Dye Log →
          </button>
        </div>
      </section>

      <section aria-labelledby="dye-log-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="dye-log-heading"
              className="font-serif text-2xl font-medium tracking-tight"
            >
              Dye Vat &amp; Swatch Archive
            </h2>
            <p className="mt-1 text-sm text-zinc-600">
              {batches.length} {batches.length === 1 ? "batch" : "batches"} in
              your dye log
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-full border border-zinc-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setView("grid")}
              aria-label="Show swatch cards"
              aria-pressed={view === "grid"}
              className={`rounded-full p-1.5 ${
                view === "grid"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-500 hover:bg-zinc-100"
              }`}
            >
              <Grid2X2 className="size-3.5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setView("table")}
              aria-label="Show recipe table"
              aria-pressed={view === "table"}
              className={`rounded-full p-1.5 ${
                view === "table"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-500 hover:bg-zinc-100"
              }`}
            >
              <List className="size-3.5" aria-hidden />
            </button>
          </div>
        </div>

        <div className="grid gap-2 rounded-2xl border border-zinc-200 bg-white p-3 sm:grid-cols-[minmax(0,1fr)_180px_190px]">
          <label className="relative block">
            <span className="sr-only">Search dye batches</span>
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search dye source or batch title..."
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-2 pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
            />
          </label>
          <label>
            <span className="sr-only">Filter by fiber type</span>
            <select
              value={fiberFilter}
              onChange={(event) => setFiberFilter(event.target.value)}
              className={inputClass}
            >
              <option>All</option>
              {FIBER_TYPES.map((fiber) => (
                <option key={fiber}>{fiber}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Filter by modifier</span>
            <select
              value={modifierFilter}
              onChange={(event) => setModifierFilter(event.target.value)}
              className={inputClass}
            >
              <option>All</option>
              {MODIFIER_TYPES.map((modifier) => (
                <option key={modifier}>{modifier}</option>
              ))}
            </select>
          </label>
        </div>

        {filteredBatches.length ? (
          view === "grid" ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredBatches.map((batch) => (
                <NaturalDyeBatchCard
                  key={batch.id}
                  batch={batch}
                  onEdit={() => openEdit(batch)}
                  onDuplicate={() => duplicateBatch(batch)}
                  onDelete={() => void deleteBatch(batch)}
                />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-[10px] tracking-wide text-zinc-500 uppercase">
                  <tr>
                    <th className="px-3 py-3">Batch</th>
                    <th className="px-3 py-3">Fiber</th>
                    <th className="px-3 py-3">Date</th>
                    <th className="px-3 py-3">Recipe</th>
                    <th className="px-3 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredBatches.map((batch) => (
                    <tr key={batch.id} className="align-top">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="size-8 shrink-0 rounded-md border border-black/5"
                            style={{ backgroundColor: batch.swatch_hex }}
                          />
                          <span>
                            <span className="block font-medium text-zinc-900">
                              {batch.title}
                            </span>
                            <span className="text-zinc-500">
                              {batch.dye_source}
                            </span>
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-zinc-600">
                        {batch.fiber_type}
                      </td>
                      <td className="px-3 py-3 text-zinc-600">
                        {displayBatchDate(batch.batch_date)}
                      </td>
                      <td className="max-w-md px-3 py-3 leading-relaxed text-zinc-600">
                        {formulaSummary(batch)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => duplicateBatch(batch)}
                            aria-label={`Duplicate ${batch.title}`}
                            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100"
                          >
                            <Copy className="size-3.5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(batch)}
                            aria-label={`Edit ${batch.title}`}
                            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100"
                          >
                            <Pencil className="size-3.5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteBatch(batch)}
                            aria-label={`Delete ${batch.title}`}
                            disabled={savingDeleteId === batch.id}
                            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-red-600 disabled:opacity-50"
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white/70 px-4 py-12 text-center">
            <p className="font-serif text-xl text-zinc-800">
              {batches.length ? "No batches match this view" : "Your dye log is ready"}
            </p>
            <p className="mt-1 text-sm text-zinc-500">
              {batches.length
                ? "Try a different search or filter."
                : "Save a recipe or create a new batch to begin your swatch archive."}
            </p>
          </div>
        )}
      </section>

      {modal ? (
        <NaturalDyeModal
          mode={modal.mode}
          batchId={modal.batchId}
          initialValues={modal.initialValues}
          onClose={() => setModal(null)}
          onSaved={batchSaved}
        />
      ) : null}
    </div>
  );
}
