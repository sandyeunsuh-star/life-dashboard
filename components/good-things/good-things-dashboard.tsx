"use client";

import { Heart, Shuffle, Trash2 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import {
  GOOD_THING_CATEGORIES,
  type GoodThingCategory,
} from "@/lib/good-things/constants";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  createLifeGoodThing,
  deleteLifeGoodThing,
  updateLifeGoodThing,
} from "@/lib/supabase/queries/good-things";
import type { LifeGoodThingRow } from "@/lib/supabase/types/good-things";

function formatMonthLabel(iso: string) {
  const [y, m] = iso.split("-");
  const date = new Date(Number(y), Number(m) - 1, 1);
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(date);
}

function CategoryPill({
  label,
  active,
  onClick,
}: {
  label: string;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
        active
          ? "border-stone-800 bg-stone-900 text-white"
          : "border-stone-200 bg-white/90 text-stone-600 hover:border-stone-300"
      }`}
    >
      {label}
    </button>
  );
}

export function GoodThingsDashboard({
  initialEntries,
  todayDate,
}: {
  initialEntries: LifeGoodThingRow[];
  todayDate: string;
}) {
  const supabase = createBrowserClientInstance();
  const [entries, setEntries] = useState(initialEntries);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<GoodThingCategory | "">("");
  const [happenedOn, setHappenedOn] = useState(todayDate);
  const [filterCategory, setFilterCategory] = useState<string | "all">("all");
  const [shuffleId, setShuffleId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 3600);
  }, []);

  const filtered = useMemo(() => {
    if (filterCategory === "all") return entries;
    return entries.filter((row) => row.category === filterCategory);
  }, [entries, filterCategory]);

  const grouped = useMemo(() => {
    const map = new Map<string, LifeGoodThingRow[]>();
    for (const row of filtered) {
      const monthKey = row.happened_on.slice(0, 7);
      if (!map.has(monthKey)) map.set(monthKey, []);
      map.get(monthKey)!.push(row);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const shuffleEntry = shuffleId
    ? entries.find((row) => row.id === shuffleId)
    : null;

  async function handleSave(event?: React.FormEvent) {
    event?.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    const result = await createLifeGoodThing(supabase, {
      title: trimmed,
      category: category || null,
      happened_on: happenedOn,
    });
    if (result.error || !result.data) {
      showToast(formatSupabaseError(result.error ?? "Could not save."));
      return;
    }
    setEntries((current) => [result.data!, ...current]);
    setTitle("");
    showToast("Good thing noted.");
  }

  function shuffleGoodThing() {
    if (!entries.length) {
      showToast("Add a few good things first.");
      return;
    }
    const pick = entries[Math.floor(Math.random() * entries.length)]!;
    setShuffleId(pick.id);
    window.setTimeout(() => {
      document.getElementById(`good-thing-${pick.id}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 80);
  }

  async function toggleFavorite(row: LifeGoodThingRow) {
    const result = await updateLifeGoodThing(supabase, row.id, {
      is_favorite: !row.is_favorite,
    });
    if (result.error || !result.data) {
      showToast(formatSupabaseError(result.error ?? "Could not update."));
      return;
    }
    setEntries((current) =>
      current.map((item) => (item.id === row.id ? result.data! : item)),
    );
  }

  async function removeEntry(row: LifeGoodThingRow) {
    if (!window.confirm("Delete this good thing?")) return;
    const { error } = await deleteLifeGoodThing(supabase, row.id);
    if (error) {
      showToast(formatSupabaseError(error));
      return;
    }
    setEntries((current) => current.filter((item) => item.id !== row.id));
    if (shuffleId === row.id) setShuffleId(null);
  }

  async function saveEntryField(
    row: LifeGoodThingRow,
    patch: { title?: string; story?: string },
  ) {
    const result = await updateLifeGoodThing(supabase, row.id, patch);
    if (result.error || !result.data) {
      showToast(formatSupabaseError(result.error ?? "Could not save."));
      return;
    }
    setEntries((current) =>
      current.map((item) => (item.id === row.id ? result.data! : item)),
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 bg-[#FAF8F5] px-4 py-8 pb-28 sm:px-6 sm:py-10">
      <header className="mb-8 border-b border-stone-200 pb-6">
        <p className="font-mono text-[10px] tracking-[0.22em] text-stone-500 uppercase">
          Journal & Moments
        </p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-4xl font-medium tracking-tight text-stone-900 sm:text-5xl">
              Good Things
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-stone-600">
              Good things are always happening to me — a light ledger of proof.
            </p>
          </div>
          <button
            type="button"
            onClick={shuffleGoodThing}
            className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-800 shadow-sm hover:bg-stone-50"
          >
            <Shuffle className="size-4" />
            Shuffle a good thing
          </button>
        </div>
      </header>

      {shuffleEntry ? (
        <div className="mb-6 rounded-2xl border border-amber-200/80 bg-amber-50/90 p-5 shadow-xs">
          <p className="font-mono text-[10px] tracking-[0.18em] text-amber-800/80 uppercase">
            A little reminder
          </p>
          <p className="mt-2 font-serif text-xl text-stone-900">{shuffleEntry.title}</p>
          {shuffleEntry.story ? (
            <p className="mt-2 text-sm text-stone-700">{shuffleEntry.story}</p>
          ) : null}
        </div>
      ) : null}

      <form
        onSubmit={(event) => void handleSave(event)}
        className="mb-8 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <label className="sr-only" htmlFor="good-thing-input">
          What good thing happened?
        </label>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            id="good-thing-input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="What good thing happened?"
            className="min-w-0 flex-1 rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:border-stone-400 focus:outline-none"
          />
          <input
            type="date"
            value={happenedOn}
            onChange={(event) => setHappenedOn(event.target.value)}
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
            aria-label="Date"
          />
          <button
            type="submit"
            disabled={!title.trim()}
            className="rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-stone-800 disabled:opacity-40"
          >
            Save
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {GOOD_THING_CATEGORIES.map((cat) => (
            <CategoryPill
              key={cat}
              label={cat}
              active={category === cat}
              onClick={() => setCategory((current) => (current === cat ? "" : cat))}
            />
          ))}
        </div>
      </form>

      <div className="mb-4 flex flex-wrap gap-1.5">
        <CategoryPill
          label="All"
          active={filterCategory === "all"}
          onClick={() => setFilterCategory("all")}
        />
        {GOOD_THING_CATEGORIES.map((cat) => (
          <CategoryPill
            key={cat}
            label={cat}
            active={filterCategory === cat}
            onClick={() => setFilterCategory(cat)}
          />
        ))}
      </div>

      {grouped.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white/60 px-4 py-12 text-center">
          <p className="font-serif text-lg text-stone-700">Your good things will gather here.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {grouped.map(([monthKey, rows]) => (
            <section key={monthKey}>
              <h2 className="mb-3 font-serif text-lg font-medium text-stone-800">
                {formatMonthLabel(`${monthKey}-01`)}
              </h2>
              <ul className="space-y-3">
                {rows.map((row) => (
                  <li
                    key={row.id}
                    id={`good-thing-${row.id}`}
                    className={`rounded-2xl border bg-white p-4 shadow-xs transition ${
                      shuffleId === row.id
                        ? "border-amber-300 ring-2 ring-amber-200/80"
                        : "border-stone-200/90"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <time className="text-[11px] font-medium text-stone-500">
                          {row.happened_on}
                        </time>
                        <input
                          defaultValue={row.title}
                          onBlur={(event) => {
                            if (event.target.value.trim() !== row.title) {
                              void saveEntryField(row, { title: event.target.value });
                            }
                          }}
                          className="mt-1 block w-full border-0 bg-transparent font-serif text-lg text-stone-900 outline-none"
                        />
                        <textarea
                          defaultValue={row.story}
                          placeholder="Optional note…"
                          rows={2}
                          onBlur={(event) => {
                            if (event.target.value !== row.story) {
                              void saveEntryField(row, { story: event.target.value });
                            }
                          }}
                          className="mt-2 w-full resize-y border-0 bg-transparent text-sm text-stone-600 outline-none placeholder:text-stone-400"
                        />
                        {row.category ? (
                          <span className="mt-2 inline-block rounded-full border border-stone-200 px-2 py-0.5 text-[10px] font-medium text-stone-600">
                            {row.category}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          onClick={() => void toggleFavorite(row)}
                          className={`rounded-lg p-2 ${
                            row.is_favorite
                              ? "text-rose-600"
                              : "text-stone-400 hover:text-rose-500"
                          }`}
                          aria-label={row.is_favorite ? "Unfavorite" : "Favorite"}
                        >
                          <Heart
                            className="size-4"
                            fill={row.is_favorite ? "currentColor" : "none"}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeEntry(row)}
                          className="rounded-lg p-2 text-stone-400 hover:bg-red-50 hover:text-red-700"
                          aria-label="Delete"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {toast ? (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-[90] max-w-sm -translate-x-1/2 rounded-xl border border-stone-700 bg-stone-900 px-4 py-3 text-center text-sm text-white"
        >
          {toast}
        </div>
      ) : null}
    </main>
  );
}