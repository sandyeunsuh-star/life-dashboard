"use client";

import { Shuffle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import { fetchGratitudeSnapshot, saveGratitudeEntry } from "@/lib/supabase/queries/gratitude";
import { todayLocalDateIso } from "@/lib/tidy/backdate-dates";
import { pickRandomGratitudeMemory } from "@/lib/gratitude/smile-jar";
import type { GratitudeEntryRow, GratitudeMemoryPick } from "@/lib/supabase/types/gratitude";

export function GratitudeMiniWidget() {
  const supabase = createBrowserClientInstance();
  const today = todayLocalDateIso();
  const [entries, setEntries] = useState<GratitudeEntryRow[]>([]);
  const [todayEntry, setTodayEntry] = useState<GratitudeEntryRow | null>(null);
  const [memory, setMemory] = useState<GratitudeMemoryPick | null>(null);
  const [favorite, setFavorite] = useState("");
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    const result = await fetchGratitudeSnapshot(supabase);
    if (result.data) {
      setEntries(result.data.entries);
      setTodayEntry(result.data.todayEntry);
      setMemory(result.data.randomMemory);
    }
  }, [supabase]);

  useEffect(() => { void reload(); }, [reload]);

  async function saveFavorite() {
    if (!favorite.trim()) return;
    setSaving(true);
    const result = await saveGratitudeEntry(supabase, {
      entry_date: today,
      favorite_thing: favorite,
    });
    setSaving(false);
    if (result.data?.entry) {
      setTodayEntry(result.data.entry);
      setFavorite("");
      await reload();
    }
  }

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-zinc-500">
          Smile jar
        </h2>
        <Shuffle
          className="size-3.5 text-zinc-400"
          aria-hidden
        />
      </div>
      {todayEntry ? (
        <div className="mt-3">
          {memory ? (
            <>
              <p className="line-clamp-2 text-xs leading-relaxed text-zinc-600">{memory.label}</p>
              <button
                type="button"
                onClick={() => setMemory(pickRandomGratitudeMemory(entries, { seed: `${Date.now()}-${Math.random()}` }))}
                className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-zinc-700"
              >
                <Shuffle className="size-3" /> Shuffle memory
              </button>
            </>
          ) : (
            <p className="text-xs text-zinc-500">Smile jar is ready for more memories.</p>
          )}
        </div>
      ) : (
        <form
          onSubmit={(event) => { event.preventDefault(); void saveFavorite(); }}
          className="mt-2.5 flex items-center gap-2"
        >
          <input
            value={favorite}
            onChange={(event) => setFavorite(event.target.value)}
            placeholder="One thing making you smile today..."
            className="h-9 min-w-0 flex-1 rounded-lg border border-zinc-200 px-2.5 text-xs text-zinc-900 placeholder:text-zinc-400"
          />
          <button
            type="submit"
            disabled={saving || !favorite.trim()}
            className="h-9 shrink-0 rounded-lg bg-zinc-900 px-2.5 text-xs font-semibold text-white disabled:opacity-40"
          >
            {saving ? "Saving…" : "Save (+5 pts)"}
          </button>
        </form>
      )}
    </section>
  );
}
