"use client";

import {
  Check,
  ChevronDown,
  Droplets,
  FileSpreadsheet,
  FlaskConical,
  Leaf,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { BulkEditOilsModal } from "@/app/apothecary/bulk-edit-oils-modal";
import { ApothecaryImportModal } from "@/app/apothecary/import-oils-modal";
import { ApothecaryOilModal } from "@/app/apothecary/oil-modal";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  deleteApothecaryBlend,
  deleteApothecaryOil,
  bulkDeleteApothecaryOils,
  bulkUpdateApothecaryOils,
  importApothecaryOils,
  logApothecaryRitual,
  saveApothecaryBlend,
  saveApothecaryOil,
  updateApothecaryOil,
} from "@/lib/supabase/queries/apothecary";
import type {
  ApothecaryBlendOil,
  ApothecaryBlendRow,
  ApothecaryBulkUpdatePatch,
  ApothecaryCsvImportRow,
  ApothecaryDiffuseLog,
  ApothecaryNoteTier,
  ApothecaryOilInput,
  ApothecaryOilRow,
  ApothecarySnapshot,
} from "@/lib/supabase/types/apothecary";

const MOODS = [
  "Deep Focus",
  "Rainy Sunday",
  "Cozy Bakery",
  "Spa Reset",
  "Sleepy Cloud",
  "Fresh Morning",
] as const;
type Mood = (typeof MOODS)[number];
type Segment = "all" | "owned" | "wishlist";

const MOOD_FITS: Record<Mood, string[]> = {
  "Deep Focus": ["focus", "fresh", "herbal", "woody", "rosemary", "peppermint"],
  "Rainy Sunday": ["rain", "calm", "earthy", "woody", "cedarwood", "vetiver"],
  "Cozy Bakery": ["cozy", "warm", "spicy", "vanilla", "cinnamon", "clove"],
  "Spa Reset": ["spa", "reset", "floral", "herbal", "lavender", "eucalyptus"],
  "Sleepy Cloud": ["sleep", "soft", "calm", "floral", "lavender", "cedarwood"],
  "Fresh Morning": ["fresh", "morning", "citrus", "bright", "lemon", "bergamot"],
};

const TIERS: ApothecaryNoteTier[] = ["Top", "Middle", "Base"];
const inputClass =
  "rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-stone-400 focus:border-stone-400 focus:outline-none";

function unique(values: (string | null | undefined)[]) {
  return [...new Set(values.map((value) => value?.trim()).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b));
}

function scentAccent(oil: ApothecaryOilRow) {
  const scent = oil.scent_types[0]?.toLowerCase();
  if (scent === "citrus") return "border-amber-200 bg-amber-50/70";
  if (scent === "woody" || scent === "spicy") return "border-orange-200 bg-orange-50/70";
  if (scent === "herbal" || scent === "earthy") return "border-emerald-200 bg-emerald-50/70";
  if (scent === "floral") return "border-rose-200 bg-rose-50/70";
  if (scent === "resinous") return "border-violet-200 bg-violet-50/70";
  return "border-sky-200 bg-sky-50/70";
}

function formatRecipe(recipe: ApothecaryBlendOil[]) {
  return recipe
    .map((item) => `${item.drops} ${item.drops === 1 ? "drop" : "drops"} ${item.oil_name}`)
    .join(" · ");
}

function formatDiffuseTimestamp(value: string) {
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function buildRecipe(oils: ApothecaryOilRow[]): ApothecaryBlendOil[] {
  const byTier = (tier: ApothecaryNoteTier) =>
    oils.find((oil) => oil.note_tier === tier);
  const chosen: ApothecaryOilRow[] = [];
  for (const tier of TIERS) {
    const oil = byTier(tier);
    if (oil && !chosen.some((item) => item.id === oil.id)) chosen.push(oil);
  }
  for (const oil of oils) {
    if (chosen.length >= 3) break;
    if (!chosen.some((item) => item.id === oil.id)) chosen.push(oil);
  }
  return chosen.slice(0, 3).map((oil, index) => ({
    oil_id: oil.id,
    oil_name: oil.name,
    note_tier: (oil.note_tier?.toLowerCase() ??
      TIERS[index]?.toLowerCase() ??
      "middle") as ApothecaryBlendOil["note_tier"],
    drops: oil.note_tier === "Base" ? 1 : oil.note_tier === "Middle" ? 2 : 3,
  }));
}

function matchesMood(oil: ApothecaryOilRow, mood: Mood) {
  const terms = MOOD_FITS[mood].map((term) => term.toLowerCase());
  const tags = [...oil.moods, ...oil.scent_types]
    .map((value) => value.toLowerCase());
  return tags.some((tag) => terms.some((term) => tag.includes(term) || term.includes(tag)));
}

function blendInputToRecipe(
  tiers: Record<ApothecaryNoteTier, string>,
  drops: Record<ApothecaryNoteTier, number>,
  oils: ApothecaryOilRow[],
): ApothecaryBlendOil[] {
  return TIERS.flatMap((tier) => {
    const oil = oils.find((item) => item.id === tiers[tier]);
    return oil
      ? [{
          oil_id: oil.id,
          oil_name: oil.name,
          note_tier: tier.toLowerCase() as ApothecaryBlendOil["note_tier"],
          drops: drops[tier],
        }]
      : [];
  });
}

function buildCustomRecipe(oils: ApothecaryOilRow[]): ApothecaryBlendOil[] {
  return oils
    .filter((oil) => oil.id.trim() && oil.name.trim())
    .slice(0, 3)
    .map((oil, index) => {
      const noteTier = oil.note_tier?.toLowerCase();
      return {
        oil_id: oil.id.trim(),
        oil_name: oil.name.trim(),
        note_tier:
          noteTier === "middle" || noteTier === "base" ? noteTier : "top",
        drops: 3 - index,
      };
    });
}

function Pill({
  children,
  tone = "stone",
}: {
  children: React.ReactNode;
  tone?: "stone" | "sage" | "rose" | "amber";
}) {
  const tones = {
    stone: "bg-stone-100 text-stone-600",
    sage: "bg-emerald-50 text-emerald-800",
    rose: "bg-rose-50 text-rose-700",
    amber: "bg-amber-50 text-amber-800",
  };
  return (
    <span className={`rounded-full px-2.5 py-1 text-[10px] font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

function OilCard({
  oil,
  diffuseCount,
  selected,
  onToggleSelect,
  onEdit,
  onDelete,
  onMarkOwned,
  onToggleLow,
  onDiffuse,
  detailsCollapsed,
  onToggleDetails,
  busy,
}: {
  oil: ApothecaryOilRow;
  diffuseCount: number;
  selected: boolean;
  onToggleSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMarkOwned: () => void;
  onToggleLow: () => void;
  onDiffuse: () => void;
  detailsCollapsed: boolean;
  onToggleDetails: () => void;
  busy: boolean;
}) {
  const selectControl = (
    <input
      type="checkbox"
      checked={selected}
      onChange={onToggleSelect}
      aria-label={`Select ${oil.name}`}
      className="size-4 rounded border-white/80 accent-zinc-900"
    />
  );

  return (
    <article className={`overflow-hidden rounded-2xl border bg-white shadow-xs transition hover:-translate-y-0.5 hover:shadow-sm ${scentAccent(oil)}`}>
      {oil.image_url ? (
        <div className="relative flex h-32 w-full items-center justify-center bg-stone-50/60 p-2">
          <img
            src={oil.image_url}
            alt={oil.name}
            loading="lazy"
            className="h-full w-full object-contain"
          />
          <label className="absolute left-3 top-3 flex size-7 cursor-pointer items-center justify-center rounded-md bg-white/90 shadow-sm">
            {selectControl}
          </label>
          <span className="absolute right-3 top-3">
            <Pill tone={oil.status === "owned" ? "sage" : "stone"}>
              {oil.status === "owned" ? "Owned" : "Wishlist"}
            </Pill>
          </span>
          {oil.is_running_low ? (
            <span className="absolute bottom-2.5 left-3">
              <Pill tone="amber">Running low</Pill>
            </span>
          ) : null}
        </div>
      ) : (
        <div className="flex items-center justify-between px-4 pt-3">
          <label className="flex size-7 cursor-pointer items-center justify-center rounded-md bg-stone-50">
            {selectControl}
          </label>
          <Pill tone={oil.status === "owned" ? "sage" : "stone"}>
            {oil.status === "owned" ? "Owned" : "Wishlist"}
          </Pill>
        </div>
      )}
      <div className="space-y-3 p-4">
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate font-serif text-lg leading-tight text-zinc-900">
                {oil.name}
              </h3>
              {diffuseCount > 0 ? (
                <span className="mt-1 inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                  Diffused {diffuseCount}×
                </span>
              ) : null}
            </div>
            <span className="shrink-0 rounded-md border border-stone-200 px-2 py-1 font-mono text-[9px] tracking-wide text-stone-500 uppercase">
              {oil.note_tier ?? "No tier"}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="truncate text-xs text-stone-500">
              {oil.brand || "Brand not listed"}
            </p>
            <button
              type="button"
              onClick={onToggleDetails}
              aria-expanded={!detailsCollapsed}
              aria-controls={`oil-details-${oil.id}`}
              aria-label={`${detailsCollapsed ? "Expand" : "Collapse"} details for ${oil.name}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[10px] font-medium text-stone-500 transition hover:bg-stone-100 hover:text-zinc-800"
            >
              <ChevronDown
                className={`size-3.5 transition-transform ${detailsCollapsed ? "" : "rotate-180"}`}
                aria-hidden
              />
              {detailsCollapsed ? "Show details" : "Hide details"}
            </button>
          </div>
        </div>
        <div id={`oil-details-${oil.id}`} hidden={detailsCollapsed} className="space-y-2">
          {oil.sets.length || oil.moods.length || oil.scent_types.length || oil.bottle_size ? (
            <div className="space-y-2">
              {oil.sets.length ? (
                <div className="flex flex-wrap gap-1">
                  {oil.sets.map((set) => <Pill key={set}>{set}</Pill>)}
                </div>
              ) : null}
              {oil.moods.length ? (
                <div className="flex flex-wrap gap-1">
                  {oil.moods.map((mood) => <Pill key={mood} tone="rose">{mood}</Pill>)}
                </div>
              ) : null}
              {oil.scent_types.length ? (
                <div className="flex flex-wrap gap-1">
                  {oil.scent_types.map((scent) => <Pill key={scent} tone="amber">{scent}</Pill>)}
                </div>
              ) : null}
              {oil.bottle_size ? <Pill>{oil.bottle_size}</Pill> : null}
            </div>
          ) : (
            <p className="text-[11px] text-stone-400">Add scent notes and moods</p>
          )}
          {oil.aroma_notes ? (
            <p className="line-clamp-2 border-t border-stone-100 pt-2 text-xs leading-relaxed text-stone-500">
              {oil.aroma_notes}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-1 border-t border-stone-100 pt-2">
          {oil.status === "owned" ? (
            <>
              <button
                type="button"
                onClick={onToggleLow}
                disabled={busy}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
                  oil.is_running_low
                    ? "bg-amber-100 text-amber-900"
                    : "text-stone-500 hover:bg-stone-50"
                }`}
              >
                <Droplets className="size-3.5" aria-hidden />
                {oil.is_running_low ? "Running low" : "Mark low"}
              </button>
              <button
                type="button"
                onClick={onDiffuse}
                disabled={busy}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-stone-500 transition hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-50"
              >
                Diffuse
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onMarkOwned}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
            >
              <Check className="size-3.5" aria-hidden />
              Mark Owned
            </button>
          )}
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit ${oil.name}`}
            className="ml-auto rounded-lg p-2 text-stone-400 hover:bg-stone-50 hover:text-stone-700"
          >
            <Pencil className="size-3.5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete ${oil.name}`}
            disabled={busy}
            className="rounded-lg p-2 text-stone-400 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
          >
            <Trash2 className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    </article>
  );
}

export function ApothecaryDashboard({
  initial,
}: {
  initial: ApothecarySnapshot;
}) {
  const [oils, setOils] = useState(initial.oils);
  const [blends, setBlends] = useState(initial.blends);
  const [ritualLoggedToday, setRitualLoggedToday] = useState(initial.ritualLoggedToday);
  const [modalOil, setModalOil] = useState<ApothecaryOilRow | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [segment, setSegment] = useState<Segment>("all");
  const [runningLowOnly, setRunningLowOnly] = useState(false);
  const [oilSort, setOilSort] = useState<"name" | "most-diffused">("name");
  const [oilDiffuseStats, setOilDiffuseStats] = useState(initial.oilDiffuseStats);
  const [blendDiffuseCounts, setBlendDiffuseCounts] = useState(initial.blendDiffuseCounts);
  const [recentDiffuseLogs, setRecentDiffuseLogs] = useState(initial.recentDiffuseLogs);
  const [allOilDetailsExpanded, setAllOilDetailsExpanded] = useState(true);
  const [oilDetailOverrides, setOilDetailOverrides] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [setFilter, setSetFilter] = useState("");
  const [moodFilter, setMoodFilter] = useState("");
  const [scentFilter, setScentFilter] = useState("");
  const [selectedMood, setSelectedMood] = useState<Mood | null>(null);
  const [moodRecipe, setMoodRecipe] = useState<ApothecaryBlendOil[]>([]);
  const [scentPickerOpen, setScentPickerOpen] = useState(false);
  const [scentPickerQuery, setScentPickerQuery] = useState("");
  const [scentPickerSelection, setScentPickerSelection] = useState<Set<string>>(new Set());
  const [blendTitle, setBlendTitle] = useState("");
  const [builderTiers, setBuilderTiers] = useState<Record<ApothecaryNoteTier, string>>({
    Top: "",
    Middle: "",
    Base: "",
  });
  const [builderDrops, setBuilderDrops] = useState<Record<ApothecaryNoteTier, number>>({
    Top: 3,
    Middle: 2,
    Base: 1,
  });
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; error: boolean } | null>(null);
  const [importToast, setImportToast] = useState<string | null>(null);

  useEffect(() => {
    if (!importToast) return;
    const timeoutId = window.setTimeout(() => setImportToast(null), 3600);
    return () => window.clearTimeout(timeoutId);
  }, [importToast]);

  const ownedOils = useMemo(() => oils.filter((oil) => oil.status === "owned"), [oils]);
  const brands = useMemo(() => unique(oils.map((oil) => oil.brand)), [oils]);
  const sets = useMemo(() => unique(oils.flatMap((oil) => oil.sets)), [oils]);
  const moods = useMemo(() => unique(oils.flatMap((oil) => oil.moods)), [oils]);
  const scentTypes = useMemo(() => unique(oils.flatMap((oil) => oil.scent_types)), [oils]);
  const activeBlend = blends.find((blend) => blend.is_active_diffuser) ?? null;
  const savedBlends = blends.filter((blend) => blend.is_saved_formula);
  const selectedOils = [...selectedIds].flatMap((id) => {
    const oil = oils.find((item) => item.id === id);
    return oil ? [oil] : [];
  });
  const pickerSelectedOils = ownedOils.filter((oil) => scentPickerSelection.has(oil.id));
  const pickerNeedle = scentPickerQuery.trim().toLocaleLowerCase();
  const pickerOils = ownedOils.filter((oil) =>
    [oil.name, oil.brand ?? "", ...oil.scent_types, ...oil.moods]
      .some((value) => value.toLocaleLowerCase().includes(pickerNeedle)),
  );
  const canLoadSelected =
    selectedOils.length > 0 &&
    selectedOils.length <= 3 &&
    selectedOils.every((oil) => oil.status === "owned");
  const allCount = oils.length;
  const ownedCount = oils.filter((oil) => oil.status === "owned").length;
  const wishlistCount = allCount - ownedCount;
  const activeFilters =
    Boolean(query.trim()) ||
    Boolean(brandFilter || setFilter || moodFilter || scentFilter) ||
    runningLowOnly ||
    segment !== "all" ||
    oilSort !== "name";

  const visibleOils = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const filtered = oils.filter((oil) => {
      if (segment !== "all" && oil.status !== segment) return false;
      if (runningLowOnly && !oil.is_running_low) return false;
      if (brandFilter && oil.brand !== brandFilter) return false;
      if (setFilter && !oil.sets.includes(setFilter)) return false;
      if (moodFilter && !oil.moods.includes(moodFilter)) return false;
      if (scentFilter && !oil.scent_types.includes(scentFilter)) return false;
      if (!needle) return true;
      return [
        oil.name,
        oil.brand ?? "",
        ...oil.sets,
        ...oil.moods,
        ...oil.scent_types,
      ].some((value) => value.toLocaleLowerCase().includes(needle));
    });
    return filtered.sort((a, b) => {
      if (oilSort === "most-diffused") {
        const countDifference =
          (oilDiffuseStats[b.id]?.diffuseCount ?? 0) -
          (oilDiffuseStats[a.id]?.diffuseCount ?? 0);
        if (countDifference) return countDifference;
      }
      return a.name.localeCompare(b.name);
    });
  }, [
    oils,
    segment,
    runningLowOnly,
    brandFilter,
    setFilter,
    moodFilter,
    scentFilter,
    query,
    oilSort,
    oilDiffuseStats,
  ]);
  const allVisibleSelected =
    visibleOils.length > 0 &&
    visibleOils.every((oil) => selectedIds.has(oil.id));

  function showFeedback(message: string, error = false) {
    setFeedback({ message, error });
  }

  function openCreateOil() {
    setModalOil(null);
    setModalOpen(true);
  }

  async function saveOil(input: ApothecaryOilInput, id?: string) {
    const result = await saveApothecaryOil(createBrowserClientInstance(), input, id);
    if (result.error || !result.data) {
      throw new Error(formatSupabaseError(result.error ?? "Could not save this oil."));
    }
    setOils((current) => {
      const withoutSaved = current.filter((oil) => oil.id !== result.data!.id);
      return [...withoutSaved, result.data!].sort((a, b) => a.name.localeCompare(b.name));
    });
    setModalOpen(false);
    showFeedback(id ? "Oil details updated." : "Oil added to your shelf.");
  }

  async function importCsvRows(
    rows: ApothecaryCsvImportRow[],
    updateExisting: boolean,
  ) {
    const result = await importApothecaryOils(
      createBrowserClientInstance(),
      rows,
      updateExisting,
    );
    if (result.error || !result.data) {
      throw new Error(formatSupabaseError(result.error ?? "Could not import these oils."));
    }
    const imported = result.data;
    setOils((current) => {
      const byId = new Map(current.map((oil) => [oil.id, oil]));
      imported.forEach((oil) => byId.set(oil.id, oil));
      return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
    });
    setImportOpen(false);
    const message = `Imported ${imported.length} ${imported.length === 1 ? "oil" : "oils"}`;
    showFeedback(`${message}.`);
    setImportToast(message);
    return imported.length;
  }

  async function patchOil(
    oil: ApothecaryOilRow,
    patch: Partial<Pick<ApothecaryOilRow, "status" | "is_running_low">>,
  ) {
    setBusyAction(oil.id);
    setFeedback(null);
    const result = await updateApothecaryOil(createBrowserClientInstance(), oil.id, patch);
    setBusyAction(null);
    if (result.error || !result.data) {
      showFeedback(formatSupabaseError(result.error ?? "Could not update this oil."), true);
      return;
    }
    setOils((current) => current.map((item) => item.id === oil.id ? result.data! : item));
    showFeedback(patch.status === "owned" ? `${oil.name} is on your shelf.` : "Oil updated.");
  }

  function toggleOilSelection(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleVisibleSelection() {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (allVisibleSelected) {
        visibleOils.forEach((oil) => next.delete(oil.id));
      } else {
        visibleOils.forEach((oil) => next.add(oil.id));
      }
      return next;
    });
  }

  function toggleAllOilDetails() {
    setAllOilDetailsExpanded((expanded) => !expanded);
    setOilDetailOverrides({});
  }

  function toggleOilDetails(id: string, isCollapsed: boolean) {
    setOilDetailOverrides((current) => ({
      ...current,
      [id]: !isCollapsed,
    }));
  }

  async function saveBulkEdit(patch: ApothecaryBulkUpdatePatch) {
    setBulkBusy(true);
    setFeedback(null);
    const result = await bulkUpdateApothecaryOils(
      createBrowserClientInstance(),
      [...selectedIds],
      patch,
    );
    setBulkBusy(false);
    if (result.error || !result.data) {
      throw new Error(formatSupabaseError(result.error ?? "Could not update selected oils."));
    }
    const updatedOils = result.data;
    const updatedById = new Map(updatedOils.map((oil) => [oil.id, oil]));
    setOils((current) => current.map((oil) => updatedById.get(oil.id) ?? oil));
    setSelectedIds(new Set());
    setBulkEditOpen(false);
    showFeedback(`Updated ${updatedOils.length} ${updatedOils.length === 1 ? "oil" : "oils"}.`);
    return updatedOils;
  }

  async function deleteSelectedOils() {
    const ids = [...selectedIds];
    if (!ids.length) return;
    if (!window.confirm(`Delete ${ids.length} selected ${ids.length === 1 ? "oil" : "oils"}? This cannot be undone.`)) {
      return;
    }
    setBulkBusy(true);
    setFeedback(null);
    const result = await bulkDeleteApothecaryOils(createBrowserClientInstance(), ids);
    setBulkBusy(false);
    if (result.error) {
      showFeedback(formatSupabaseError(result.error), true);
      return;
    }
    const deletedIds = new Set(ids);
    setOils((current) => current.filter((oil) => !deletedIds.has(oil.id)));
    setSelectedIds(new Set());
    showFeedback(`Deleted ${ids.length} ${ids.length === 1 ? "oil" : "oils"}.`);
  }

  async function removeOil(oil: ApothecaryOilRow) {
    if (!window.confirm(`Remove ${oil.name} from your oil shelf?`)) return;
    setBusyAction(oil.id);
    const result = await deleteApothecaryOil(createBrowserClientInstance(), oil.id);
    setBusyAction(null);
    if (result.error) {
      showFeedback(formatSupabaseError(result.error), true);
      return;
    }
    setOils((current) => current.filter((item) => item.id !== oil.id));
    showFeedback(`${oil.name} removed from your shelf.`);
  }

  async function persistBlend(
    title: string,
    recipe: ApothecaryBlendOil[],
    setActive: boolean,
    id?: string,
    isSavedFormula = true,
  ) {
    setBusyAction("blend");
    setFeedback(null);
    const result = await saveApothecaryBlend(createBrowserClientInstance(), {
      id,
      title,
      recipe,
      setActive,
      isSavedFormula,
    });
    setBusyAction(null);
    if (!result.data) {
      showFeedback(formatSupabaseError(result.error ?? "Could not save this blend."), true);
      return false;
    }
    const savedBlend = result.data;
    setBlends((current) => {
      const updated = current
        .filter((blend) => blend.id !== savedBlend.id)
        .map((blend) =>
          setActive && blend.is_active_diffuser
            ? { ...blend, is_active_diffuser: false }
            : blend,
        );
      return [savedBlend, ...updated];
    });
    if (result.diffuseLog) {
      const loggedOils = [...new Set(result.diffuseLog.oil_ids)];
      setOilDiffuseStats((current) => {
        const next = { ...current };
        for (const oilId of loggedOils) {
          const previous = next[oilId] ?? {
            diffuseCount: 0,
            lastDiffusedAt: null,
          };
          next[oilId] = {
            diffuseCount: previous.diffuseCount + 1,
            lastDiffusedAt: result.diffuseLog!.diffused_at,
          };
        }
        return next;
      });
      setBlendDiffuseCounts((current) => ({
        ...current,
        [savedBlend.id]: (current[savedBlend.id] ?? 0) + 1,
      }));
      setRecentDiffuseLogs((current) => [
        result.diffuseLog!,
        ...current.filter((log) => log.id !== result.diffuseLog!.id),
      ].slice(0, 10));
    }
    setBlendTitle("");
    if (result.error) {
      showFeedback(
        `${savedBlend.title} is in the diffuser, but its diffuse session could not be recorded: ${formatSupabaseError(result.error)}`,
        true,
      );
    } else {
      showFeedback(setActive ? `${savedBlend.title} is now in the diffuser.` : "Blend saved to your shelf.");
    }
    return true;
  }

  async function diffuseAgain(log: ApothecaryDiffuseLog) {
    const existingBlend = blends.find((blend) => blend.id === log.blend_id);
    await persistBlend(
      log.title,
      log.recipe,
      true,
      existingBlend?.id,
      existingBlend?.is_saved_formula ?? log.recipe.length > 1,
    );
  }

  async function loadOilsInDiffuser(selected: ApothecaryOilRow[]) {
    if (
      selected.length < 1 ||
      selected.length > 3 ||
      selected.some((oil) =>
        oil.status !== "owned" || !oil.id.trim() || !oil.name.trim(),
      )
    ) {
      showFeedback("Choose one to three owned oils to load in the diffuser.", true);
      return false;
    }
    const title = selected.length === 1 ? selected[0].name : "Custom Blend";
    const reusableQuickBlend =
      selected.length === 1
        ? blends.find((blend) =>
            !blend.is_saved_formula &&
            blend.recipe.length === 1 &&
            blend.recipe[0]?.oil_id === selected[0].id,
          ) ?? (activeBlend && !activeBlend.is_saved_formula ? activeBlend : undefined)
        : undefined;
    const loaded = await persistBlend(
      title,
      buildCustomRecipe(selected),
      true,
      reusableQuickBlend?.id,
      selected.length > 1,
    );
    if (loaded) window.scrollTo({ top: 0, behavior: "smooth" });
    return loaded;
  }

  async function clearDiffuser() {
    if (!activeBlend || busyAction === "blend") return;
    setBusyAction("blend");
    setFeedback(null);
    const result = await saveApothecaryBlend(createBrowserClientInstance(), {
      id: activeBlend.id,
      title: activeBlend.title,
      recipe: activeBlend.recipe,
      setActive: false,
      isSavedFormula: activeBlend.is_saved_formula,
    });
    setBusyAction(null);
    if (result.error || !result.data) {
      showFeedback(formatSupabaseError(result.error ?? "Could not clear the diffuser."), true);
      return;
    }
    setBlends((current) =>
      current.map((blend) => blend.id === result.data!.id ? result.data! : blend),
    );
    showFeedback("The diffuser is now empty.");
  }

  function toggleScentPickerSelection(id: string) {
    setScentPickerSelection((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else if (next.size < 3) {
        next.add(id);
      }
      return next;
    });
  }

  async function loadSelectedShelfOils() {
    if (!canLoadSelected || busyAction === "blend") return;
    const loaded = await loadOilsInDiffuser(selectedOils);
    if (loaded) setSelectedIds(new Set());
  }

  function chooseMood(mood: Mood) {
    setSelectedMood(mood);
    const matching = ownedOils.filter((oil) => matchesMood(oil, mood));
    setMoodRecipe(buildRecipe(matching));
  }

  async function surpriseMe() {
    if (ownedOils.length < 2) {
      showFeedback("Add at least two owned oils to make a shelf surprise.", true);
      return;
    }
    const shuffled = [...ownedOils];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    const recipe = buildRecipe(shuffled.slice(0, Math.min(3, shuffled.length)));
    await persistBlend("Shelf Surprise", recipe, true);
  }

  async function putMoodRecipeInDiffuser() {
    if (!selectedMood || !moodRecipe.length) return;
    await persistBlend(
      `${selectedMood} Blend`,
      moodRecipe,
      true,
      undefined,
      moodRecipe.length > 1,
    );
  }

  async function saveBuilderBlend(setActive: boolean) {
    const recipe = blendInputToRecipe(builderTiers, builderDrops, ownedOils);
    if (!recipe.length) {
      showFeedback("Choose at least one owned oil for your blend.", true);
      return;
    }
    const title = blendTitle.trim() || "Untitled Blend";
    const saved = await persistBlend(title, recipe, setActive);
    if (saved) {
      setBuilderTiers({ Top: "", Middle: "", Base: "" });
      setBuilderDrops({ Top: 3, Middle: 2, Base: 1 });
    }
  }

  async function logRitual() {
    if (!activeBlend || ritualLoggedToday) return;
    setBusyAction("ritual");
    setFeedback(null);
    const result = await logApothecaryRitual(
      createBrowserClientInstance(),
      activeBlend,
      initial.todayDate,
    );
    setBusyAction(null);
    if (result.error) {
      showFeedback(formatSupabaseError(result.error), true);
      return;
    }
    setRitualLoggedToday(true);
    showFeedback(result.awarded ? "+5 Tidy Guild points for your scent ritual." : "Today’s diffuser ritual is already logged.");
  }

  async function removeBlend(blend: ApothecaryBlendRow) {
    if (!window.confirm(`Remove ${blend.title} from saved blends?`)) return;
    const result = await deleteApothecaryBlend(createBrowserClientInstance(), blend.id);
    if (result.error) {
      showFeedback(formatSupabaseError(result.error), true);
      return;
    }
    setBlends((current) => current.filter((item) => item.id !== blend.id));
    showFeedback("Saved blend removed.");
  }

  function clearFilters() {
    setSegment("all");
    setRunningLowOnly(false);
    setQuery("");
    setBrandFilter("");
    setSetFilter("");
    setMoodFilter("");
    setScentFilter("");
    setOilSort("name");
  }

  return (
    <main className="min-h-full bg-[#FAF8F5] text-zinc-900">
      <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 pb-6">
          <div>
            <p className="font-mono text-[10px] tracking-[0.2em] text-stone-500 uppercase">
              Botanicals · Personal collection
            </p>
            <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight sm:text-4xl">
              The Apothecary
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-stone-600">
              A little scent library for everyday rituals, thoughtful blends, and notes from the shelf.
            </p>
          </div>
        </header>

        {feedback ? (
          <p
            role={feedback.error ? "alert" : "status"}
            className={`rounded-xl border px-3 py-2.5 text-sm ${
              feedback.error
                ? "border-rose-200 bg-rose-50 text-rose-800"
                : "border-stone-200 bg-white text-stone-700"
            }`}
          >
            {feedback.message}
          </p>
        ) : null}

        <section aria-label="Sensory studio" className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] tracking-[0.18em] text-stone-500 uppercase">
                Make room for a breath
              </p>
              <h2 className="mt-1 font-serif text-2xl text-zinc-900">Sensory Studio</h2>
            </div>
            <span className="hidden text-xs text-stone-400 sm:inline">
              Three gentle ways to find a blend
            </span>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <article className="flex flex-col rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-800">
                  <Droplets className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="font-mono text-[9px] tracking-[0.16em] text-stone-400 uppercase">
                    Daily ritual
                  </p>
                  <h3 className="mt-1 font-serif text-xl">What&apos;s in the Diffuser?</h3>
                </div>
              </div>
              <div className="my-4 min-h-20 rounded-xl bg-[#FAF8F5] p-3.5">
                {activeBlend ? (
                  <>
                    <p className="font-medium text-zinc-900">{activeBlend.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-stone-600">
                      {formatRecipe(activeBlend.recipe)}
                    </p>
                    <p className="mt-1 text-[10px] text-stone-500">
                      Diffused {blendDiffuseCounts[activeBlend.id] ?? 0}{" "}
                      {(blendDiffuseCounts[activeBlend.id] ?? 0) === 1 ? "time" : "times"}
                    </p>
                    <button
                      type="button"
                      onClick={() => void clearDiffuser()}
                      disabled={busyAction === "blend"}
                      className="mt-2 text-[10px] font-medium text-stone-500 underline decoration-stone-300 underline-offset-2 hover:text-zinc-900 disabled:opacity-50"
                    >
                      Empty Diffuser
                    </button>
                  </>
                ) : (
                  <p className="text-sm leading-relaxed text-stone-500">
                    The diffuser is empty. Choose a scent or make your own blend.
                  </p>
                )}
              </div>
              <details className="mb-4 rounded-xl border border-stone-100 bg-white/70 px-3 py-2">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[11px] font-medium text-stone-600">
                  <span>
                    Recent Diffuse Log
                    <span className="ml-1.5 text-stone-400">({recentDiffuseLogs.length})</span>
                  </span>
                  <ChevronDown className="size-3.5 shrink-0 text-stone-400" aria-hidden />
                </summary>
                {recentDiffuseLogs.length ? (
                  <ul className="mt-2 space-y-2 border-t border-stone-100 pt-2">
                    {recentDiffuseLogs.slice(0, 5).map((log) => (
                      <li
                        key={log.id}
                        className="flex items-center justify-between gap-2 text-[10px]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-stone-700">{log.title}</p>
                          <p className="text-stone-400">{formatDiffuseTimestamp(log.diffused_at)}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void diffuseAgain(log)}
                          disabled={busyAction === "blend"}
                          className="shrink-0 rounded-full px-2 py-1 font-medium text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                        >
                          Diffuse Again
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 border-t border-stone-100 pt-2 text-[10px] text-stone-400">
                    Your diffuser sessions will appear here.
                  </p>
                )}
              </details>
              <div className="mt-auto space-y-2">
                <button
                  type="button"
                  onClick={() => void logRitual()}
                  disabled={!activeBlend || ritualLoggedToday || busyAction === "ritual"}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-zinc-900 px-3 py-2.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:bg-stone-300"
                >
                  {ritualLoggedToday ? (
                    <Check className="size-3.5" aria-hidden />
                  ) : (
                    <Sparkles className="size-3.5" aria-hidden />
                  )}
                  {ritualLoggedToday ? "Ritual logged today" : "Log Daily Scent Ritual (+5 Tidy Guild pts)"}
                </button>
                <div className="relative">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => {
                        setScentPickerOpen((open) => !open);
                        setScentPickerQuery("");
                      }}
                      aria-expanded={scentPickerOpen}
                      aria-controls="diffuser-scent-picker"
                      disabled={busyAction === "blend"}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-stone-200 px-3 py-2 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Plus className="size-3.5" aria-hidden />
                      Add Scent
                    </button>
                    <button
                      type="button"
                      onClick={() => void surpriseMe()}
                      disabled={busyAction === "blend" || ownedOils.length < 2}
                      className="flex-1 rounded-full border border-stone-200 px-3 py-2 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Surprise Me From My Shelf
                    </button>
                  </div>
                  {scentPickerOpen ? (
                    <div
                      id="diffuser-scent-picker"
                      className="absolute inset-x-0 top-full z-20 mt-2 rounded-2xl border border-stone-200 bg-white p-3 shadow-lg"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="relative min-w-0 flex-1">
                          <span className="sr-only">Search owned oils</span>
                          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-stone-400" aria-hidden />
                          <input
                            autoFocus
                            value={scentPickerQuery}
                            onChange={(event) => setScentPickerQuery(event.target.value)}
                            placeholder="Search owned oils…"
                            className={`${inputClass} w-full pl-9 text-xs`}
                          />
                        </label>
                        <span className="shrink-0 text-[10px] text-stone-400">
                          {pickerSelectedOils.length}/3 selected
                        </span>
                      </div>
                      <div className="mt-2 max-h-48 space-y-1 overflow-y-auto" aria-label="Owned oils">
                        {pickerOils.length ? pickerOils.map((oil) => {
                          const checked = scentPickerSelection.has(oil.id);
                          return (
                            <div
                              key={oil.id}
                              className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-stone-50"
                            >
                              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={!checked && pickerSelectedOils.length >= 3}
                                  onChange={() => toggleScentPickerSelection(oil.id)}
                                  className="size-3.5 rounded accent-zinc-900"
                                />
                                <span className="truncate text-xs text-zinc-800">{oil.name}</span>
                              </label>
                              <button
                                type="button"
                                onClick={async () => {
                                  const loaded = await loadOilsInDiffuser([oil]);
                                  if (loaded) {
                                    setScentPickerOpen(false);
                                    setScentPickerSelection(new Set());
                                  }
                                }}
                                disabled={busyAction === "blend"}
                                className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-medium text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                              >
                                Add
                              </button>
                            </div>
                          );
                        }) : (
                          <p className="px-2 py-3 text-center text-xs text-stone-500">
                            {ownedOils.length
                              ? "No owned oils match your search."
                              : "Add an owned oil to start a diffuser blend."}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const loaded = await loadOilsInDiffuser(pickerSelectedOils);
                          if (loaded) {
                            setScentPickerOpen(false);
                            setScentPickerSelection(new Set());
                          }
                        }}
                        disabled={!pickerSelectedOils.length || busyAction === "blend"}
                        className="mt-2 w-full rounded-full bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:bg-stone-300"
                      >
                        Load selected in Diffuser
                      </button>
                    </div>
                  ) : null}
                </div>
                {ownedOils.length < 2 ? (
                  <p className="text-center text-[10px] text-stone-400">
                    Add two owned oils to unlock a shelf surprise.
                  </p>
                ) : null}
              </div>
            </article>

            <article className="flex flex-col rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-800">
                  <Sparkles className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="font-mono text-[9px] tracking-[0.16em] text-stone-400 uppercase">
                    Mood & vibe
                  </p>
                  <h3 className="mt-1 font-serif text-xl">Today I Want to Feel…</h3>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {MOODS.map((mood) => (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => chooseMood(mood)}
                    aria-pressed={selectedMood === mood}
                    className={`rounded-full border px-2.5 py-1.5 text-[10px] transition ${
                      selectedMood === mood
                        ? "border-stone-800 bg-stone-800 text-white"
                        : "border-stone-200 text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    {mood}
                  </button>
                ))}
              </div>
              <div className="my-3 min-h-16 rounded-xl bg-[#FAF8F5] p-3">
                {selectedMood ? (
                  moodRecipe.length ? (
                    <>
                      <p className="text-[10px] font-medium tracking-wide text-stone-500 uppercase">
                        {selectedMood} · Top / Middle / Base
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-stone-700">
                        {formatRecipe(moodRecipe)}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs leading-relaxed text-stone-500">
                      No owned oils match this mood yet. Add moods or scent types to your shelf.
                    </p>
                  )
                ) : (
                  <p className="text-xs leading-relaxed text-stone-500">
                    Pick the feeling you&apos;re looking for; suggestions use only owned oils.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void putMoodRecipeInDiffuser()}
                disabled={!moodRecipe.length || busyAction === "blend"}
                className="mt-auto w-full rounded-full border border-stone-200 px-3 py-2.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                Put in Diffuser
              </button>
            </article>

            <article className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                  <FlaskConical className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="font-mono text-[9px] tracking-[0.16em] text-stone-400 uppercase">
                    Compose a recipe
                  </p>
                  <h3 className="mt-1 font-serif text-xl">Blend Builder</h3>
                </div>
              </div>
              <label className="mt-4 block">
                <span className="sr-only">Blend name</span>
                <input
                  value={blendTitle}
                  onChange={(event) => setBlendTitle(event.target.value)}
                  placeholder="Name this blend"
                  className={`${inputClass} w-full`}
                />
              </label>
              <div className="mt-3 space-y-2.5">
                {TIERS.map((tier) => {
                  const eligible = ownedOils.filter((oil) => oil.note_tier === tier);
                  return (
                    <div key={tier} className="grid grid-cols-[4.5rem_minmax(0,1fr)_5rem] items-center gap-2">
                      <span className="font-mono text-[9px] tracking-wide text-stone-500 uppercase">
                        {tier}
                      </span>
                      <select
                        aria-label={`${tier} note oil`}
                        value={builderTiers[tier]}
                        onChange={(event) =>
                          setBuilderTiers((current) => ({ ...current, [tier]: event.target.value }))
                        }
                        className={`${inputClass} min-w-0 px-2 py-2 text-xs`}
                      >
                        <option value="">Choose oil</option>
                        {eligible.map((oil) => (
                          <option key={oil.id} value={oil.id}>{oil.name}</option>
                        ))}
                      </select>
                      <div className="flex items-center justify-between rounded-xl border border-stone-200 bg-white px-1.5 py-1">
                        <button
                          type="button"
                          aria-label={`Remove one ${tier.toLowerCase()} note drop`}
                          disabled={builderDrops[tier] <= 1}
                          onClick={() => setBuilderDrops((current) => ({
                            ...current,
                            [tier]: Math.max(1, current[tier] - 1),
                          }))}
                          className="size-6 rounded-full text-stone-500 hover:bg-stone-50 disabled:opacity-35"
                        >
                          −
                        </button>
                        <span className="font-mono text-[10px] tabular-nums">{builderDrops[tier]}</span>
                        <button
                          type="button"
                          aria-label={`Add one ${tier.toLowerCase()} note drop`}
                          disabled={builderDrops[tier] >= 6}
                          onClick={() => setBuilderDrops((current) => ({
                            ...current,
                            [tier]: Math.min(6, current[tier] + 1),
                          }))}
                          className="size-6 rounded-full text-stone-500 hover:bg-stone-50 disabled:opacity-35"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              {ownedOils.length === 0 ? (
                <p className="mt-2 text-[10px] text-stone-400">Add owned oils and set their note tiers to build a recipe.</p>
              ) : null}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void saveBuilderBlend(false)}
                  disabled={busyAction === "blend"}
                  className="rounded-full border border-stone-200 px-2 py-2.5 text-[11px] font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-50"
                >
                  Save Blend
                </button>
                <button
                  type="button"
                  onClick={() => void saveBuilderBlend(true)}
                  disabled={busyAction === "blend"}
                  className="rounded-full bg-zinc-900 px-2 py-2.5 text-[11px] font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
                >
                  Put in Diffuser
                </button>
              </div>
            </article>
          </div>
        </section>

        {savedBlends.length ? (
          <section aria-labelledby="saved-blends-heading" className="space-y-3">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] tracking-[0.18em] text-stone-500 uppercase">
                  Personal formulas
                </p>
                <h2 id="saved-blends-heading" className="mt-1 font-serif text-2xl">
                  Saved Blends
                </h2>
              </div>
              <span className="text-xs text-stone-400">{savedBlends.length} recipes</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {savedBlends.map((blend) => (
                <article key={blend.id} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-lg">{blend.title}</h3>
                      {blend.is_active_diffuser ? <Pill tone="sage">In diffuser</Pill> : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => void removeBlend(blend)}
                      aria-label={`Delete ${blend.title}`}
                      className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-stone-600">
                    {formatRecipe(blend.recipe)}
                  </p>
                  {!blend.is_active_diffuser ? (
                    <button
                      type="button"
                      onClick={() => void persistBlend(blend.title, blend.recipe, true, blend.id)}
                      disabled={busyAction === "blend"}
                      className="mt-3 rounded-full border border-stone-200 px-3 py-1.5 text-[11px] font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-50"
                    >
                      Set in Diffuser
                    </button>
                  ) : null}
                </article>
              ))}
            </div>
          </section>
        ) : null}

        <section aria-labelledby="oil-shelf-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] tracking-[0.18em] text-stone-500 uppercase">
                Bottles, blends & discoveries
              </p>
              <h2 id="oil-shelf-heading" className="mt-1 font-serif text-2xl">The Oil Shelf</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="mr-1 text-xs text-stone-500">
                {ownedCount} owned · {wishlistCount} wishlisted
              </p>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3.5 py-2 text-xs font-medium text-stone-600 transition hover:bg-stone-50"
              >
                <FileSpreadsheet className="size-3.5" aria-hidden />
                Import CSV
              </button>
              <button
                type="button"
                onClick={openCreateOil}
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-700"
              >
                <Plus className="size-3.5" aria-hidden />
                Add Oil
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs sm:p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                ["all", `All (${allCount})`],
                ["owned", `Owned (${ownedCount})`],
                ["wishlist", `Wishlist (${wishlistCount})`],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setSegment(value)}
                  aria-pressed={segment === value}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    segment === value
                      ? "bg-zinc-900 text-white"
                      : "text-stone-600 hover:bg-stone-100"
                  }`}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={toggleVisibleSelection}
                disabled={!visibleOils.length}
                className="rounded-full border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-40"
              >
                {allVisibleSelected ? "Deselect visible" : "Select visible"}
              </button>
              <button
                type="button"
                onClick={toggleAllOilDetails}
                aria-pressed={!allOilDetailsExpanded}
                disabled={!oils.length}
                className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-50 disabled:opacity-40"
              >
                <ChevronDown
                  className={`size-3.5 transition-transform ${allOilDetailsExpanded ? "rotate-180" : ""}`}
                  aria-hidden
                />
                {allOilDetailsExpanded ? "Collapse details" : "Expand details"}
              </button>
              <select
                aria-label="Sort oils"
                value={oilSort}
                onChange={(event) =>
                  setOilSort(event.target.value as "name" | "most-diffused")
                }
                className={`${inputClass} w-auto py-1.5 text-xs`}
              >
                <option value="name">Shelf order</option>
                <option value="most-diffused">Most Diffused</option>
              </select>
              <button
                type="button"
                onClick={() => setRunningLowOnly((current) => !current)}
                aria-pressed={runningLowOnly}
                className={`ml-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  runningLowOnly
                    ? "border-amber-300 bg-amber-100 text-amber-900"
                    : "border-stone-200 text-stone-600 hover:bg-stone-50"
                }`}
              >
                <Droplets className="size-3.5" aria-hidden />
                Running Low
              </button>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <label className="relative sm:col-span-2 lg:col-span-1">
                <span className="sr-only">Search oils</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-stone-400" aria-hidden />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search name, brand, mood…"
                  className={`${inputClass} w-full pl-9 text-xs`}
                />
              </label>
              <select aria-label="Filter by brand" value={brandFilter} onChange={(event) => setBrandFilter(event.target.value)} className={`${inputClass} text-xs`}>
                <option value="">All brands</option>
                {brands.map((brand) => <option key={brand}>{brand}</option>)}
              </select>
              <select aria-label="Filter by set" value={setFilter} onChange={(event) => setSetFilter(event.target.value)} className={`${inputClass} text-xs`}>
                <option value="">All sets</option>
                {sets.map((set) => <option key={set}>{set}</option>)}
              </select>
              <select aria-label="Filter by mood" value={moodFilter} onChange={(event) => setMoodFilter(event.target.value)} className={`${inputClass} text-xs`}>
                <option value="">All moods</option>
                {moods.map((mood) => <option key={mood}>{mood}</option>)}
              </select>
              <select aria-label="Filter by scent type" value={scentFilter} onChange={(event) => setScentFilter(event.target.value)} className={`${inputClass} text-xs`}>
                <option value="">All scent types</option>
                {scentTypes.map((scent) => <option key={scent}>{scent}</option>)}
              </select>
            </div>
            {activeFilters ? (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-xs font-medium text-stone-500 underline decoration-stone-300 underline-offset-2 hover:text-zinc-900"
                >
                  Clear filters
                </button>
              </div>
            ) : null}
          </div>

          {visibleOils.length ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visibleOils.map((oil) => (
                <OilCard
                  key={oil.id}
                  oil={oil}
                  diffuseCount={oilDiffuseStats[oil.id]?.diffuseCount ?? 0}
                  selected={selectedIds.has(oil.id)}
                  onToggleSelect={() => toggleOilSelection(oil.id)}
                  detailsCollapsed={
                    oilDetailOverrides[oil.id] ?? !allOilDetailsExpanded
                  }
                  onToggleDetails={() =>
                    toggleOilDetails(
                      oil.id,
                      oilDetailOverrides[oil.id] ?? !allOilDetailsExpanded,
                    )
                  }
                  busy={busyAction === oil.id || busyAction === "blend"}
                  onEdit={() => {
                    setModalOil(oil);
                    setModalOpen(true);
                  }}
                  onDelete={() => void removeOil(oil)}
                  onMarkOwned={() => void patchOil(oil, { status: "owned" })}
                  onDiffuse={() => void loadOilsInDiffuser([oil])}
                  onToggleLow={() =>
                    void patchOil(oil, { is_running_low: !oil.is_running_low })
                  }
                />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-stone-300 bg-white/70 px-5 py-12 text-center">
              <Leaf className="mx-auto size-7 text-stone-400" aria-hidden />
              <p className="mt-3 font-serif text-xl text-stone-700">
                {oils.length ? "No oils match these filters" : "Your shelf is ready"}
              </p>
              <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-stone-500">
                {oils.length
                  ? "Try a different search or clear the selected filters."
                  : "Begin with a favorite bottle, or add a wishlist oil you hope to find."}
              </p>
              {oils.length ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-4 rounded-full border border-stone-200 bg-white px-4 py-2 text-xs font-medium text-stone-600 hover:bg-stone-50"
                >
                  Clear filters
                </button>
              ) : (
                <button
                  type="button"
                  onClick={openCreateOil}
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-700"
                >
                  <Plus className="size-3.5" aria-hidden />
                  Add your first oil
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      {modalOpen ? (
        <ApothecaryOilModal
          key={modalOil?.id ?? "new-oil"}
          initial={modalOil}
          existingBrands={brands}
          existingSets={sets}
          onClose={() => setModalOpen(false)}
          onSave={saveOil}
        />
      ) : null}
      {importOpen ? (
        <ApothecaryImportModal
          onClose={() => setImportOpen(false)}
          onImport={importCsvRows}
        />
      ) : null}
      {bulkEditOpen ? (
        <BulkEditOilsModal
          selectedCount={selectedIds.size}
          existingBrands={brands}
          sets={sets}
          moods={moods}
          scentTypes={scentTypes}
          onClose={() => setBulkEditOpen(false)}
          onSave={saveBulkEdit}
        />
      ) : null}
      {importToast ? (
        <div
          role="status"
          className="fixed bottom-24 right-5 z-[60] rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm font-medium text-zinc-900 shadow-lg"
        >
          <span className="mr-2 inline-flex size-5 items-center justify-center rounded-full bg-emerald-50 text-emerald-800">
            <Check className="size-3.5" aria-hidden />
          </span>
          {importToast}
        </div>
      ) : null}
      {selectedIds.size ? (
        <div className="fixed inset-x-0 bottom-0 z-50 border-t border-stone-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur sm:px-6 sm:py-4">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-zinc-900">
              {selectedIds.size} {selectedIds.size === 1 ? "oil" : "oils"} selected
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setBulkEditOpen(true)}
                disabled={bulkBusy}
                className="rounded-full bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
              >
                Bulk Edit
              </button>
              <button
                type="button"
                onClick={() => void loadSelectedShelfOils()}
                disabled={bulkBusy || busyAction === "blend" || !canLoadSelected}
                title="Load one to three owned oils"
                className="rounded-full border border-stone-200 px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Load in Diffuser
              </button>
              <button
                type="button"
                onClick={() => void deleteSelectedOils()}
                disabled={bulkBusy}
                className="rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-800 hover:bg-rose-100 disabled:opacity-50"
              >
                {bulkBusy ? "Working…" : "Bulk Delete"}
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                disabled={bulkBusy}
                className="rounded-full border border-stone-200 px-4 py-2 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-50"
              >
                Clear selection
              </button>
            </div>
          </div>
          {!canLoadSelected ? (
            <p className="mx-auto max-w-6xl text-right text-[11px] text-stone-500">
              Load one to three owned oils at a time.
            </p>
          ) : null}
        </div>
      ) : null}
    </main>
  );
}
