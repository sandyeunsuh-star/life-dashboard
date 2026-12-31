"use client";

import { Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { upsertDecemberMagicReflection } from "@/lib/supabase/queries/december-magic";
import type {
  DecemberMagicReflectionRow,
  DecemberMagicRepeatTradition,
  DecemberMagicRepeatTraditionTag,
} from "@/lib/supabase/types/december-magic";

const FAVORITE_SLOTS = [
  { key: "favorite_bake_drink" as const, label: "Favorite Bake / Drink" },
  { key: "favorite_scent" as const, label: "Favorite Scent" },
  { key: "favorite_watch" as const, label: "Favorite Watch" },
  { key: "coziest_moment" as const, label: "Coziest Moment" },
];

function blankReflection(year: number): DecemberMagicReflectionRow {
  return {
    id: "",
    user_id: "",
    year,
    repeat_traditions: [],
    favorite_bake_drink: null,
    favorite_scent: null,
    favorite_watch: null,
    coziest_moment: null,
    closing_note: null,
    created_at: "",
    updated_at: "",
  };
}

export function DecemberMagicClosingReflections({
  year,
  initial,
  onFeedback,
}: {
  year: number;
  initial: DecemberMagicReflectionRow | null;
  onFeedback: (message: string, error?: boolean) => void;
}) {
  const supabase = createBrowserClientInstance();
  const [draft, setDraft] = useState<DecemberMagicReflectionRow>(
    () => initial ?? blankReflection(year),
  );
  const [traditionDraft, setTraditionDraft] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(initial ?? blankReflection(year));
  }, [year, initial]);

  const save = useCallback(
    async (next: DecemberMagicReflectionRow) => {
      setSaving(true);
      const result = await upsertDecemberMagicReflection(supabase, {
        year,
        repeat_traditions: next.repeat_traditions,
        favorite_bake_drink: next.favorite_bake_drink,
        favorite_scent: next.favorite_scent,
        favorite_watch: next.favorite_watch,
        coziest_moment: next.coziest_moment,
        closing_note: next.closing_note,
      });
      setSaving(false);
      if (result.error || !result.data) {
        onFeedback(formatSupabaseError(result.error ?? "Could not save."), true);
        return;
      }
      setDraft(result.data);
      onFeedback("Closing reflections saved.");
    },
    [supabase, year, onFeedback],
  );

  function addTradition() {
    const label = traditionDraft.trim();
    if (!label) return;
    const row: DecemberMagicRepeatTradition = {
      id: crypto.randomUUID(),
      label,
      tag: null,
    };
    const next: DecemberMagicReflectionRow = {
      ...draft,
      repeat_traditions: [...draft.repeat_traditions, row],
    };
    setDraft(next);
    setTraditionDraft("");
    void save(next);
  }

  function setTraditionTag(id: string, tag: DecemberMagicRepeatTraditionTag) {
    const next: DecemberMagicReflectionRow = {
      ...draft,
      repeat_traditions: draft.repeat_traditions.map((row) =>
        row.id === id ? { ...row, tag: row.tag === tag ? null : tag } : row,
      ),
    };
    setDraft(next);
    void save(next);
  }

  function updateTraditionLabel(id: string, label: string) {
    setDraft((current) => ({
      ...current,
      repeat_traditions: current.repeat_traditions.map((row) =>
        row.id === id ? { ...row, label } : row,
      ),
    }));
  }

  function removeTradition(id: string) {
    const next: DecemberMagicReflectionRow = {
      ...draft,
      repeat_traditions: draft.repeat_traditions.filter((row) => row.id !== id),
    };
    setDraft(next);
    void save(next);
  }

  const futureYear = year + 1;

  return (
    <section
      className="mt-14 border-t border-stone-200 pt-10"
      aria-labelledby="closing-reflections-heading"
    >
      <p className="font-mono text-[10px] tracking-[0.22em] text-stone-500 uppercase">
        Closing · {year}
      </p>
      <h2
        id="closing-reflections-heading"
        className="mt-2 font-serif text-2xl font-medium tracking-tight text-stone-900"
      >
        Closing Reflections &amp; Traditions
      </h2>
      <p className="mt-1 text-sm text-stone-600">
        Archive what you want to repeat, savor seasonal favorites, and leave a note for December{" "}
        {futureYear} you.
      </p>

      <div className="mt-8 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <h3 className="font-serif text-lg font-medium text-stone-900">Traditions to Repeat</h3>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            addTradition();
          }}
        >
          <input
            value={traditionDraft}
            onChange={(event) => setTraditionDraft(event.target.value)}
            placeholder="Add a tradition or cozy idea…"
            className="min-w-0 flex-1 rounded-xl border border-stone-200 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl bg-stone-900 px-3 py-2 text-sm text-white"
          >
            <Plus className="size-4" /> Add
          </button>
        </form>
        <ul className="mt-4 space-y-2">
          {draft.repeat_traditions.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-100 bg-stone-50/50 px-3 py-2"
            >
              <input
                value={row.label}
                onChange={(event) => updateTraditionLabel(row.id, event.target.value)}
                onBlur={() => void save(draft)}
                className="min-w-0 flex-1 border-0 bg-transparent text-sm text-stone-800 outline-none"
              />
              <button
                type="button"
                onClick={() => setTraditionTag(row.id, "keep")}
                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                  row.tag === "keep"
                    ? "bg-stone-900 text-white"
                    : "border border-stone-200 bg-white text-stone-600"
                }`}
              >
                Keep for {futureYear}
              </button>
              <button
                type="button"
                onClick={() => setTraditionTag(row.id, "new")}
                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                  row.tag === "new"
                    ? "bg-amber-800 text-white"
                    : "border border-stone-200 bg-white text-stone-600"
                }`}
              >
                New Idea to Try
              </button>
              <button
                type="button"
                onClick={() => removeTradition(row.id)}
                className="text-stone-400 hover:text-red-700"
                aria-label="Remove"
              >
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {FAVORITE_SLOTS.map((slot) => (
          <label key={slot.key} className="rounded-2xl border border-stone-200 bg-white/80 p-4">
            <span className="font-serif text-sm text-stone-800">{slot.label}</span>
            <input
              value={draft[slot.key] ?? ""}
              onChange={(event) =>
                setDraft((current) => ({ ...current, [slot.key]: event.target.value }))
              }
              onBlur={(event) => {
                const next = { ...draft, [slot.key]: event.target.value || null };
                void save(next);
              }}
              className="mt-2 w-full border-0 border-b border-stone-200 bg-transparent py-1 text-sm text-stone-700 outline-none focus:border-stone-400"
            />
          </label>
        ))}
      </div>

      <label className="mt-6 block rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <span className="font-serif text-base text-stone-900">
          Closing Note to Future Self
        </span>
        <span className="mt-1 block text-xs text-stone-500">
          A letter to December {futureYear} you
        </span>
        <textarea
          value={draft.closing_note ?? ""}
          onChange={(event) =>
            setDraft((current) => ({ ...current, closing_note: event.target.value }))
          }
          rows={5}
          placeholder="Dear December me…"
          className="mt-3 w-full resize-y border-0 bg-transparent text-sm leading-relaxed text-stone-700 outline-none placeholder:text-stone-400"
        />
      </label>

      <button
        type="button"
        disabled={saving}
        onClick={() => void save(draft)}
        className="mt-4 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
      >
        {saving ? "Saving…" : "Save closing reflections"}
      </button>
    </section>
  );
}