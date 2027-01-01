"use client";

import imageCompression from "browser-image-compression";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  ImagePlus,
  MapPin,
  Plus,
  Save,
  Stamp,
  Trash2,
  X,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  deleteWorldTourMemory,
  fetchWorldTourSnapshot,
  seedWorldTourItinerary,
  swapWorldTourDestinations,
  updateWorldTourMonth,
  upsertWorldTourMemory,
} from "@/lib/supabase/queries/elsewhere-here";
import { uploadLifeMemoryImageFromFile } from "@/lib/supabase/storage/memory-images";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import type {
  WorldTourMemoryInput,
  WorldTourMemoryRow,
  WorldTourMonthRow,
  WorldTourMonthUpdate,
  WorldTourSeason,
} from "@/lib/supabase/types/elsewhere-here";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const SEASONS: WorldTourSeason[] = ["Winter", "Spring", "Summer", "Autumn"];
const MEMORY_TAGS = ["At Home", "Outing", "Dish", "Outfit", "Little Moment"];
const GUIDE_FIELDS = [
  ["why_it_fits", "Why It Fits"],
  ["at_home_ritual", "At Home Ritual"],
  ["outside_outing", "Outside the Home in Seoul"],
  ["beauty_hair", "Beauty & Hair"],
  ["wardrobe_bag", "Signature Wardrobe & What's in Your Bag"],
  ["cultural_habit", "Cultural Habit"],
  ["signature_dish", "Signature Dish to Learn"],
  ["dish_notes", "Dish Notes"],
] as const;

type JournalDraft = Pick<
  WorldTourMonthRow,
  "reflection_note" | "outing_location" | "dish_verdict"
>;
type MemoryDraft = WorldTourMemoryInput;

function monthLabel(month: number) {
  return MONTH_NAMES[month - 1] ?? `Month ${month}`;
}

function parseDishVerdict(value: string) {
  const match = value.match(/^\[(\d)\/5\]\s*/);
  return match
    ? { rating: Number(match[1]), note: value.slice(match[0].length) }
    : { rating: null, note: value };
}

function destinationPatch(month: WorldTourMonthRow): WorldTourMonthUpdate {
  return {
    city: month.city,
    country: month.country,
    season: month.season,
    climate_note: month.climate_note,
    why_it_fits: month.why_it_fits,
    at_home_ritual: month.at_home_ritual,
    outside_outing: month.outside_outing,
    beauty_hair: month.beauty_hair,
    wardrobe_bag: month.wardrobe_bag,
    cultural_habit: month.cultural_habit,
    signature_dish: month.signature_dish,
    dish_notes: month.dish_notes,
    checklist: month.checklist,
  };
}

function Field({
  label,
  value,
  editing,
  onChange,
  rows = 3,
}: {
  label: string;
  value: string;
  editing: boolean;
  onChange: (value: string) => void;
  rows?: number;
}) {
  return (
    <section>
      <h3 className="font-mono text-[10px] tracking-[0.18em] text-stone-500 uppercase">
        {label}
      </h3>
      {editing ? (
        <textarea
          rows={rows}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="mt-2 w-full resize-none rounded-lg border border-stone-200 bg-white/80 px-3 py-2.5 text-sm leading-relaxed text-stone-800 outline-none focus:border-stone-400"
        />
      ) : (
        <p className="mt-2 whitespace-pre-line text-sm leading-7 text-stone-700">
          {value || <span className="italic text-stone-400">Not written yet.</span>}
        </p>
      )}
    </section>
  );
}

function JournalField({
  label,
  prompt,
  value,
  editing,
  onChange,
  rating,
  onRatingChange,
}: {
  label: string;
  prompt: string;
  value: string;
  editing: boolean;
  onChange: (value: string) => void;
  rating?: number | null;
  onRatingChange?: (rating: number) => void;
}) {
  return (
    <div className="block">
      <span className="font-mono text-[10px] tracking-[0.18em] text-stone-500 uppercase">
        {label}
      </span>
      {rating !== undefined && (rating !== null || editing) ? (
        <div className="mt-2 flex items-center gap-1" aria-label="Dish rating">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => onRatingChange?.(star)}
              disabled={!editing}
              aria-label={`${star} out of 5 stars`}
              aria-pressed={rating === star}
              className={`text-lg leading-none ${
                rating !== null && star <= rating
                  ? "text-amber-600"
                  : "text-stone-300"
              } disabled:cursor-default`}
            >
              ★
            </button>
          ))}
          {rating !== null ? (
            <span className="ml-1 text-xs text-stone-500">{rating}/5</span>
          ) : null}
        </div>
      ) : null}
      {editing ? (
        <textarea
          rows={3}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-label={label}
          placeholder={prompt}
          className="mt-2 w-full resize-none rounded-lg border border-stone-200 bg-white px-3 py-2.5 text-sm leading-relaxed outline-none focus:border-stone-400"
        />
      ) : (
        <p className="mt-2 whitespace-pre-line text-sm leading-7 text-stone-700">
          {value || <span className="italic text-stone-400">{prompt}</span>}
        </p>
      )}
    </div>
  );
}

function newMemoryDraft(monthId: string): MemoryDraft {
  return {
    month_id: monthId,
    title: "",
    entry_date: new Date().toISOString().slice(0, 10),
    story: "",
    photo_url: null,
    tag: "Little Moment",
  };
}

export function ElsewhereHereDashboard({
  initialMonths,
  initialMemories,
}: {
  initialMonths: WorldTourMonthRow[];
  initialMemories: WorldTourMemoryRow[];
}) {
  const supabase = createBrowserClientInstance();
  const [months, setMonths] = useState(initialMonths);
  const [memories, setMemories] = useState(initialMemories);
  const [selectedId, setSelectedId] = useState(initialMonths[0]?.id ?? "");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<WorldTourMonthUpdate>({});
  const [journalEditing, setJournalEditing] = useState(false);
  const [journalDraft, setJournalDraft] = useState<JournalDraft>({
    reflection_note: "",
    outing_location: "",
    dish_verdict: "",
  });
  const [dishRating, setDishRating] = useState<number | null>(null);
  const [checklistLabel, setChecklistLabel] = useState("");
  const [checklistEditId, setChecklistEditId] = useState<string | null>(null);
  const [checklistEditLabel, setChecklistEditLabel] = useState("");
  const [swapId, setSwapId] = useState("");
  const [memoryDraft, setMemoryDraft] = useState<MemoryDraft | null>(null);
  const [memoryFile, setMemoryFile] = useState<File | null>(null);
  const [memoryPreview, setMemoryPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingMemory, setSavingMemory] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!memoryPreview) return;
    return () => URL.revokeObjectURL(memoryPreview);
  }, [memoryPreview]);

  const activeMonth = useMemo(
    () => months.find((month) => month.id === selectedId) ?? months[0] ?? null,
    [months, selectedId],
  );
  const activeMemories = useMemo(
    () =>
      activeMonth
        ? memories.filter((memory) => memory.month_id === activeMonth.id)
        : [],
    [activeMonth, memories],
  );

  function showMessage(nextMessage: string) {
    setMessage(nextMessage);
    window.setTimeout(() => setMessage(null), 4200);
  }

  function replaceMonth(updated: WorldTourMonthRow) {
    setMonths((current) =>
      current.map((month) => (month.id === updated.id ? updated : month)),
    );
  }

  async function savePatch(patch: WorldTourMonthUpdate) {
    if (!activeMonth) return false;
    setLoading(true);
    const result = await updateWorldTourMonth(supabase, activeMonth.id, patch);
    setLoading(false);
    if (result.error || !result.data) {
      showMessage(formatSupabaseError(result.error));
      return false;
    }
    replaceMonth(result.data);
    return true;
  }

  async function loadItinerary() {
    setLoading(true);
    const result = await seedWorldTourItinerary(supabase);
    if (result.error) {
      setLoading(false);
      showMessage(formatSupabaseError(result.error));
      return;
    }
    const snapshot = await fetchWorldTourSnapshot(supabase);
    setLoading(false);
    if (snapshot.error || !snapshot.data) {
      showMessage(formatSupabaseError(snapshot.error));
      return;
    }
    setMonths(snapshot.data.months);
    setMemories(snapshot.data.memories);
    setSelectedId(snapshot.data.months[0]?.id ?? "");
    showMessage("The 2027 itinerary is ready.");
  }

  async function saveGuide() {
    if (await savePatch(draft)) {
      setEditing(false);
      setDraft({});
      showMessage("Destination spread saved.");
    }
  }

  function beginJournalEdit() {
    if (!activeMonth) return;
    setJournalDraft({
      reflection_note: activeMonth.reflection_note,
      outing_location: activeMonth.outing_location,
      dish_verdict: parseDishVerdict(activeMonth.dish_verdict).note,
    });
    setDishRating(parseDishVerdict(activeMonth.dish_verdict).rating);
    setJournalEditing(true);
  }

  async function saveJournal() {
    const dishVerdict = dishRating
      ? `[${dishRating}/5] ${journalDraft.dish_verdict}`.trim()
      : journalDraft.dish_verdict;
    if (await savePatch({ ...journalDraft, dish_verdict: dishVerdict })) {
      setJournalEditing(false);
      showMessage("Travel notes saved.");
    }
  }

  async function toggleChecklistItem(itemId: string, done: boolean) {
    if (!activeMonth) return;
    const checklist = activeMonth.checklist.map((item) =>
      item.id === itemId ? { ...item, done } : item,
    );
    await savePatch({ checklist });
  }

  async function addChecklistItem() {
    if (!activeMonth || !checklistLabel.trim()) return;
    const checklist = [
      ...activeMonth.checklist,
      {
        id: crypto.randomUUID(),
        label: checklistLabel.trim(),
        done: false,
      },
    ];
    if (await savePatch({ checklist })) setChecklistLabel("");
  }

  async function saveChecklistLabel(itemId: string) {
    if (!activeMonth || !checklistEditLabel.trim()) return;
    const checklist = activeMonth.checklist.map((item) =>
      item.id === itemId ? { ...item, label: checklistEditLabel.trim() } : item,
    );
    if (await savePatch({ checklist })) setChecklistEditId(null);
  }

  async function removeChecklistItem(itemId: string) {
    if (!activeMonth) return;
    await savePatch({
      checklist: activeMonth.checklist.filter((item) => item.id !== itemId),
    });
  }

  async function swapMonths() {
    if (!activeMonth || !swapId) return;
    const other = months.find((month) => month.id === swapId);
    if (!other) return;
    setLoading(true);
    const result = await swapWorldTourDestinations(supabase, activeMonth, other);
    setLoading(false);
    if (result.error || !result.data) {
      showMessage(formatSupabaseError(result.error));
      return;
    }
    for (const updated of result.data) replaceMonth(updated);
    setSwapId("");
    showMessage("The two destination spreads have been swapped.");
  }

  function startMemoryEdit(memory?: WorldTourMemoryRow) {
    if (!activeMonth) return;
    setMemoryDraft(
      memory
        ? {
            id: memory.id,
            month_id: memory.month_id,
            title: memory.title,
            entry_date: memory.entry_date,
            story: memory.story,
            photo_url: memory.photo_url,
            tag: memory.tag,
          }
        : newMemoryDraft(activeMonth.id),
    );
    setMemoryFile(null);
    setMemoryPreview(null);
  }

  async function saveMemory() {
    if (!memoryDraft) return;
    setSavingMemory(true);
    try {
      let photoUrl = memoryDraft.photo_url;
      if (memoryFile) {
        const auth = await requireAuthUser(supabase);
        if (auth.error || !auth.user) {
          showMessage(formatSupabaseError(auth.error));
          return;
        }
        const compressed = await imageCompression(memoryFile, {
          maxSizeMB: 0.85,
          maxWidthOrHeight: 1600,
          useWebWorker: true,
          fileType: "image/webp",
        });
        const uploaded = await uploadLifeMemoryImageFromFile(
          supabase,
          auth.user.id,
          compressed,
        );
        if (uploaded.error || !uploaded.publicUrl) {
          showMessage(formatSupabaseError(uploaded.error));
          return;
        }
        photoUrl = uploaded.publicUrl;
      }

      const result = await upsertWorldTourMemory(supabase, {
        ...memoryDraft,
        photo_url: photoUrl,
      });
      if (result.error || !result.data) {
        showMessage(formatSupabaseError(result.error));
        return;
      }
      setMemories((current) => {
        const exists = current.some((item) => item.id === result.data!.id);
        return exists
          ? current.map((item) =>
              item.id === result.data!.id ? result.data! : item,
            )
          : [result.data!, ...current];
      });
      setMemoryDraft(null);
      setMemoryFile(null);
      setMemoryPreview(null);
      showMessage("Moment saved to the scrapbook.");
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : "The photo could not be prepared.",
      );
    } finally {
      setSavingMemory(false);
    }
  }

  async function removeMemory(memory: WorldTourMemoryRow) {
    if (!window.confirm("Delete this scrapbook moment?")) return;
    const result = await deleteWorldTourMemory(supabase, memory.id);
    if (result.error) {
      showMessage(formatSupabaseError(result.error));
      return;
    }
    setMemories((current) => current.filter((item) => item.id !== memory.id));
    if (memoryDraft?.id === memory.id) setMemoryDraft(null);
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 bg-[#FAF8F5] px-4 py-8 pb-28 sm:px-6 sm:py-10">
      <header className="mb-8 border-b border-stone-200 pb-6">
        <p className="font-mono text-[10px] tracking-[0.22em] text-stone-500 uppercase">
          Journal & Moments · 2027
        </p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-4xl font-medium tracking-tight text-stone-900 sm:text-5xl">
              Elsewhere, Here
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-stone-600">
              Twelve months of living like a local, right from home.
            </p>
          </div>
          {months.length < 12 ? (
            <button
              type="button"
              onClick={loadItinerary}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-[#FFFCF8] px-4 py-2.5 text-sm font-medium text-stone-800 shadow-sm transition hover:bg-white disabled:opacity-50"
            >
              <Plus className="size-4" />
              {months.length ? "Fill missing months" : "Load 2027 Itinerary"}
            </button>
          ) : null}
        </div>
      </header>

      <section aria-label="2027 passport stamps">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <p className="font-mono text-[10px] tracking-[0.18em] text-stone-500 uppercase">
              The 2027 Passport
            </p>
            <p className="mt-1 font-serif text-lg text-stone-800">
              Twelve small departures
            </p>
          </div>
          <p className="text-xs text-stone-500">
            {months.filter((month) => month.is_completed).length} of 12 stamped
          </p>
        </div>
        {months.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-[#FFFCF8] px-6 py-12 text-center">
            <p className="font-serif text-xl text-stone-800">
              A year of elsewhere is waiting.
            </p>
            <p className="mt-2 text-sm text-stone-500">
              Load the itinerary to begin your monthly passport.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
            {Array.from({ length: 12 }, (_, index) => {
              const monthNumber = index + 1;
              const month = months.find((item) => item.month === monthNumber);
              const active = month?.id === activeMonth?.id;
              return (
                <button
                  key={monthNumber}
                  type="button"
                  disabled={!month}
                  onClick={() => {
                    if (!month) return;
                    setSelectedId(month.id);
                    setEditing(false);
                    setDraft({});
                    setJournalEditing(false);
                    setMemoryDraft(null);
                    setMemoryFile(null);
                    setMemoryPreview(null);
                  }}
                  className={`group min-h-28 rounded-xl border p-3 text-left transition sm:p-4 ${
                    active
                      ? "border-stone-500 bg-[#F0ECE5] shadow-sm"
                      : "border-stone-200 bg-[#FFFCF8] hover:border-stone-400"
                  } disabled:opacity-45`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-[10px] tracking-[0.16em] text-stone-500 uppercase">
                      {monthLabel(monthNumber)}
                    </span>
                    {month?.is_completed ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-800">
                        <Stamp className="size-3.5" /> Stamped ✓
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-3 truncate font-serif text-lg font-medium text-stone-900">
                    {month?.city ?? "Awaiting"}
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-stone-500">
                      {month?.country ?? "Load itinerary"}
                    </span>
                    {month ? (
                      <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-[10px] text-stone-600">
                        {month.season}
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {activeMonth ? (
        <div className="mt-8 space-y-6">
          <section className="overflow-hidden rounded-2xl border border-stone-200 bg-[#FFFCF8] shadow-sm">
            <div className="border-b border-stone-200 bg-[#F3EFE8] px-5 py-5 sm:px-8 sm:py-7">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-[10px] tracking-[0.2em] text-stone-500 uppercase">
                    {monthLabel(activeMonth.month)} · {activeMonth.year} · {activeMonth.season}
                  </p>
                  {editing ? (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <input
                        value={draft.city ?? activeMonth.city}
                        onChange={(event) =>
                          setDraft((current) => ({ ...current, city: event.target.value }))
                        }
                        aria-label="City"
                        className="rounded-lg border border-stone-300 bg-white px-3 py-2 font-serif text-2xl text-stone-900"
                      />
                      <input
                        value={draft.country ?? activeMonth.country}
                        onChange={(event) =>
                          setDraft((current) => ({ ...current, country: event.target.value }))
                        }
                        aria-label="Country"
                        className="rounded-lg border border-stone-300 bg-white px-3 py-2 font-serif text-2xl text-stone-900"
                      />
                      <select
                        value={draft.season ?? activeMonth.season}
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            season: event.target.value as WorldTourSeason,
                          }))
                        }
                        aria-label="Season"
                        className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-800"
                      >
                        {SEASONS.map((season) => (
                          <option key={season}>{season}</option>
                        ))}
                      </select>
                      <input
                        value={draft.climate_note ?? activeMonth.climate_note}
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            climate_note: event.target.value,
                          }))
                        }
                        aria-label="Climate note"
                        placeholder="Climate note"
                        className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-800"
                      />
                    </div>
                  ) : (
                    <>
                      <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-stone-900 sm:text-4xl">
                        {activeMonth.city}
                      </h2>
                      <p className="mt-1 font-serif text-lg italic text-stone-600">
                        {activeMonth.country}
                      </p>
                      <p className="mt-3 flex items-center gap-1.5 text-xs text-stone-500">
                        <MapPin className="size-3.5" />
                        {activeMonth.climate_note}
                      </p>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {editing ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void saveGuide()}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-stone-700 disabled:opacity-50"
                      >
                        <Save className="size-3.5" /> Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(false);
                          setDraft({});
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-stone-300 px-3.5 py-2 text-xs text-stone-700"
                      >
                        <X className="size-3.5" /> Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(destinationPatch(activeMonth));
                        setEditing(true);
                      }}
                      className="rounded-full border border-stone-300 bg-white/70 px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-white"
                    >
                      Edit Destination
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-stone-200/80 pt-4">
                <label htmlFor="swap-month" className="text-xs text-stone-600">
                  Swap with another month
                </label>
                <div className="relative">
                  <select
                    id="swap-month"
                    value={swapId}
                    onChange={(event) => setSwapId(event.target.value)}
                    className="appearance-none rounded-full border border-stone-300 bg-white py-1.5 pl-3 pr-8 text-xs text-stone-700"
                  >
                    <option value="">Choose a month…</option>
                    {months
                      .filter((month) => month.id !== activeMonth.id)
                      .map((month) => (
                        <option key={month.id} value={month.id}>
                          {monthLabel(month.month)} · {month.city}
                        </option>
                      ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-stone-500" />
                </div>
                <button
                  type="button"
                  disabled={!swapId || loading}
                  onClick={() => void swapMonths()}
                  className="rounded-full border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-white disabled:opacity-40"
                >
                  Swap destination & guide
                </button>
              </div>
            </div>

            <div className="grid gap-8 p-5 sm:p-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(16rem,0.65fr)]">
              <div className="space-y-6">
                {GUIDE_FIELDS.slice(0, 4).map(([field, label]) => (
                  <Field
                    key={field}
                    label={label}
                    value={String(draft[field] ?? activeMonth[field])}
                    editing={editing}
                    onChange={(value) =>
                      setDraft((current) => ({ ...current, [field]: value }))
                    }
                    rows={field === "why_it_fits" ? 2 : 4}
                  />
                ))}
                <div className="border-t border-stone-200 pt-6">
                  <Field
                    label={GUIDE_FIELDS[4][1]}
                    value={String(draft.wardrobe_bag ?? activeMonth.wardrobe_bag)}
                    editing={editing}
                    onChange={(value) =>
                      setDraft((current) => ({ ...current, wardrobe_bag: value }))
                    }
                    rows={4}
                  />
                </div>
                {GUIDE_FIELDS.slice(5).map(([field, label]) => (
                  <Field
                    key={field}
                    label={label}
                    value={String(draft[field] ?? activeMonth[field])}
                    editing={editing}
                    onChange={(value) =>
                      setDraft((current) => ({ ...current, [field]: value }))
                    }
                    rows={field === "signature_dish" ? 2 : 4}
                  />
                ))}
              </div>

              <aside className="rounded-xl border border-stone-200 bg-[#F8F5EF] p-4 sm:p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-[10px] tracking-[0.18em] text-stone-500 uppercase">
                      Monthly Rituals
                    </p>
                    <h3 className="mt-1 font-serif text-xl text-stone-900">
                      The little checklist
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void savePatch({ is_completed: !activeMonth.is_completed })
                    }
                    aria-pressed={activeMonth.is_completed}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium transition ${
                      activeMonth.is_completed
                        ? "bg-emerald-100 text-emerald-900"
                        : "border border-stone-300 bg-white text-stone-700"
                    }`}
                  >
                    {activeMonth.is_completed ? (
                      <CheckCircle2 className="size-3.5" />
                    ) : (
                      <Stamp className="size-3.5" />
                    )}
                    {activeMonth.is_completed ? "Stamped ✓" : "Stamp This Month Complete"}
                  </button>
                </div>
                <ul className="mt-5 space-y-3">
                  {activeMonth.checklist.map((item) => (
                    <li key={item.id} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void toggleChecklistItem(item.id, !item.done)}
                        aria-label={`${item.done ? "Uncheck" : "Check"} ${item.label}`}
                        className="shrink-0 text-stone-500 hover:text-stone-900"
                      >
                        {item.done ? (
                          <CheckCircle2 className="size-4 text-emerald-700" />
                        ) : (
                          <Circle className="size-4" />
                        )}
                      </button>
                      {checklistEditId === item.id ? (
                        <>
                          <input
                            autoFocus
                            value={checklistEditLabel}
                            onChange={(event) =>
                              setChecklistEditLabel(event.target.value)
                            }
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                void saveChecklistLabel(item.id);
                              }
                              if (event.key === "Escape") setChecklistEditId(null);
                            }}
                            className="min-w-0 flex-1 rounded border border-stone-300 bg-white px-2 py-1 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => void saveChecklistLabel(item.id)}
                            aria-label="Save checklist item"
                            className="text-emerald-800"
                          >
                            <Check className="size-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setChecklistEditId(item.id);
                              setChecklistEditLabel(item.label);
                            }}
                            className={`min-w-0 flex-1 text-left text-sm ${
                              item.done
                                ? "text-stone-400 line-through"
                                : "text-stone-700"
                            }`}
                          >
                            {item.label}
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeChecklistItem(item.id)}
                            aria-label={`Delete ${item.label}`}
                            className="text-stone-400 hover:text-rose-700"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
                <form
                  className="mt-4 flex gap-2 border-t border-stone-200 pt-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void addChecklistItem();
                  }}
                >
                  <input
                    value={checklistLabel}
                    onChange={(event) => setChecklistLabel(event.target.value)}
                    placeholder="Add a ritual"
                    className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={!checklistLabel.trim() || loading}
                    aria-label="Add checklist item"
                    className="rounded-lg bg-stone-800 p-2 text-white disabled:opacity-40"
                  >
                    <Plus className="size-4" />
                  </button>
                </form>
              </aside>
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-[#FFFCF8] p-5 shadow-sm sm:p-8">
            <div className="mb-6 flex flex-wrap items-start justify-between gap-3 border-b border-stone-200 pb-4">
              <div>
                <p className="font-mono text-[10px] tracking-[0.2em] text-stone-500 uppercase">
                  Travel Log
                </p>
                <h2 className="mt-1 font-serif text-2xl font-medium text-stone-900">
                  The month, as it happened
                </h2>
              </div>
              {journalEditing ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void saveJournal()}
                    disabled={loading}
                    className="inline-flex items-center gap-1 rounded-full bg-stone-900 px-3 py-2 text-xs text-white disabled:opacity-50"
                  >
                    <Save className="size-3.5" /> Save notes
                  </button>
                  <button
                    type="button"
                    onClick={() => setJournalEditing(false)}
                    className="rounded-full border border-stone-300 px-3 py-2 text-xs text-stone-700"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={beginJournalEdit}
                  className="rounded-full border border-stone-300 px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
                >
                  Edit travel notes
                </button>
              )}
            </div>
            <div className="grid gap-6 md:grid-cols-3">
              <JournalField
                label="Reflection"
                prompt="How did it feel to live here this month?"
                value={
                  journalEditing
                    ? journalDraft.reflection_note
                    : activeMonth.reflection_note
                }
                editing={journalEditing}
                onChange={(value) =>
                  setJournalDraft((current) => ({
                    ...current,
                    reflection_note: value,
                  }))
                }
              />
              <JournalField
                label="Where I Actually Went in Seoul"
                prompt="A place, a street, a small detour…"
                value={
                  journalEditing
                    ? journalDraft.outing_location
                    : activeMonth.outing_location
                }
                editing={journalEditing}
                onChange={(value) =>
                  setJournalDraft((current) => ({
                    ...current,
                    outing_location: value,
                  }))
                }
              />
              <JournalField
                label="Signature Dish Verdict"
                prompt="How did it turn out? Would you make it again?"
                value={
                  journalEditing
                    ? journalDraft.dish_verdict
                    : parseDishVerdict(activeMonth.dish_verdict).note
                }
                editing={journalEditing}
                onChange={(value) =>
                  setJournalDraft((current) => ({
                    ...current,
                    dish_verdict: value,
                  }))
                }
                rating={
                  journalEditing
                    ? dishRating
                    : parseDishVerdict(activeMonth.dish_verdict).rating
                }
                onRatingChange={setDishRating}
              />
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-[#F3EFE8] p-5 sm:p-8">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] tracking-[0.2em] text-stone-500 uppercase">
                  Travel Log & Scrapbook
                </p>
                <h2 className="mt-1 font-serif text-2xl font-medium text-stone-900">
                  Little moments from {monthLabel(activeMonth.month)}
                </h2>
              </div>
              {!memoryDraft ? (
                <button
                  type="button"
                  onClick={() => startMemoryEdit()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-stone-700"
                >
                  <Plus className="size-4" /> Add a moment
                </button>
              ) : null}
            </div>

            {memoryDraft ? (
              <div className="mb-6 rounded-xl border border-stone-200 bg-[#FFFCF8] p-4 sm:p-5">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <h3 className="font-serif text-xl text-stone-900">
                    {memoryDraft.id ? "Edit scrapbook card" : "A new page"}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setMemoryDraft(null);
                      setMemoryFile(null);
                      setMemoryPreview(null);
                    }}
                    aria-label="Close memory editor"
                    className="rounded-full p-1.5 text-stone-500 hover:bg-stone-100"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-xs text-stone-600">Title</span>
                    <input
                      value={memoryDraft.title}
                      onChange={(event) =>
                        setMemoryDraft((current) =>
                          current ? { ...current, title: event.target.value } : current,
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm"
                      placeholder="A little moment worth keeping"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs text-stone-600">Date</span>
                    <input
                      type="date"
                      value={memoryDraft.entry_date}
                      onChange={(event) =>
                        setMemoryDraft((current) =>
                          current
                            ? { ...current, entry_date: event.target.value }
                            : current,
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-xs text-stone-600">Tag</span>
                    <input
                      list="elsewhere-memory-tags"
                      value={memoryDraft.tag}
                      onChange={(event) =>
                        setMemoryDraft((current) =>
                          current ? { ...current, tag: event.target.value } : current,
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm"
                    />
                    <datalist id="elsewhere-memory-tags">
                      {MEMORY_TAGS.map((tag) => (
                        <option key={tag} value={tag} />
                      ))}
                    </datalist>
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-xs text-stone-600">Story</span>
                    <textarea
                      rows={4}
                      value={memoryDraft.story}
                      onChange={(event) =>
                        setMemoryDraft((current) =>
                          current ? { ...current, story: event.target.value } : current,
                        )
                      }
                      className="mt-1 w-full resize-none rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm leading-relaxed"
                      placeholder="What happened, and what do you want to remember?"
                    />
                  </label>
                </div>
                {(memoryPreview || memoryDraft.photo_url) ? (
                  <div className="relative mt-4 max-w-md overflow-hidden rounded-lg border border-stone-200 bg-white p-2">
                    <Image
                      src={memoryPreview ?? memoryDraft.photo_url ?? ""}
                      alt=""
                      width={800}
                      height={600}
                      unoptimized
                      className="max-h-64 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setMemoryDraft((current) =>
                          current ? { ...current, photo_url: null } : current,
                        );
                        setMemoryFile(null);
                        setMemoryPreview(null);
                      }}
                      className="absolute right-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs text-stone-700 shadow"
                    >
                      Remove photo
                    </button>
                  </div>
                ) : null}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-700 hover:bg-stone-50">
                    <ImagePlus className="size-4" />
                    Add or replace photo
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (!file) return;
                        setMemoryFile(file);
                        setMemoryPreview(URL.createObjectURL(file));
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => void saveMemory()}
                    disabled={savingMemory || !memoryDraft.title.trim()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
                  >
                    <Save className="size-4" />
                    {savingMemory ? "Saving…" : "Save moment"}
                  </button>
                </div>
              </div>
            ) : null}

            {activeMemories.length === 0 && !memoryDraft ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-[#FFFCF8]/70 px-5 py-10 text-center">
                <p className="font-serif text-lg text-stone-700">
                  This page is ready for its first moment.
                </p>
                <p className="mt-1 text-sm text-stone-500">
                  Add a photo, a dish note, or something ordinary you loved.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {activeMemories.map((memory) => (
                  <article
                    key={memory.id}
                    className="overflow-hidden rounded-lg border border-stone-200 bg-[#FFFCF8] p-3 shadow-sm"
                  >
                    <div className="rotate-[-0.4deg] rounded border border-stone-100 bg-white p-2 pb-3 shadow-sm">
                      {memory.photo_url ? (
                        <Image
                          src={memory.photo_url}
                          alt=""
                          width={800}
                          height={600}
                          unoptimized
                          className="aspect-[4/3] w-full object-cover"
                        />
                      ) : (
                        <div className="flex aspect-[4/3] items-center justify-center bg-[#F3EFE8] text-stone-400">
                          <ImagePlus className="size-7" />
                        </div>
                      )}
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[10px] font-medium text-stone-600">
                          {memory.tag || "Little Moment"}
                        </span>
                        <time className="text-[10px] text-stone-500">
                          {memory.entry_date}
                        </time>
                      </div>
                      <h3 className="mt-2 font-serif text-lg font-medium text-stone-900">
                        {memory.title}
                      </h3>
                      {memory.story ? (
                        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-stone-600">
                          {memory.story}
                        </p>
                      ) : null}
                    </div>
                    <div className="mt-3 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => startMemoryEdit(memory)}
                        className="rounded-full border border-stone-200 px-3 py-1.5 text-xs text-stone-700 hover:bg-stone-50"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeMemory(memory)}
                        aria-label={`Delete ${memory.title}`}
                        className="rounded-full border border-stone-200 px-2.5 py-1.5 text-stone-500 hover:border-rose-200 hover:text-rose-700"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {message ? (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl bg-stone-900 px-4 py-3 text-sm text-white shadow-xl"
        >
          {message}
        </div>
      ) : null}
    </main>
  );
}
