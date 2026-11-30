"use client";

import { Edit3, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";

import { GratitudeSmileJar } from "@/app/gratitude/gratitude-smile-jar";
import { GratitudeTodayCard } from "@/app/gratitude/gratitude-today-card";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { deleteGratitudeEntry, fetchGratitudeSnapshot } from "@/lib/supabase/queries/gratitude";
import type { GratitudeEntryRow, GratitudeSnapshot } from "@/lib/supabase/types/gratitude";

export function GratitudeDashboard({ initial }: { initial: GratitudeSnapshot }) {
  const supabase = createBrowserClientInstance();
  const [entries, setEntries] = useState(initial.entries);
  const [todayEntry, setTodayEntry] = useState(initial.todayEntry);
  const [selectedEntry, setSelectedEntry] = useState<GratitudeEntryRow | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const result = await fetchGratitudeSnapshot(supabase);
    if (result.data) {
      setEntries(result.data.entries);
      setTodayEntry(result.data.todayEntry);
    }
  }, [supabase]);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 4200);
  }

  async function removeEntry(entry: GratitudeEntryRow) {
    const { error } = await deleteGratitudeEntry(supabase, entry.id);
    if (error) {
      showToast(formatSupabaseError(error));
      return;
    }
    setEntries((current) => current.filter((item) => item.id !== entry.id));
    if (todayEntry?.id === entry.id) setTodayEntry(null);
    if (selectedEntry?.id === entry.id) setSelectedEntry(null);
    showToast("Gratitude entry deleted");
  }

  return (
    <main className="mx-auto w-full max-w-full overflow-x-hidden px-3 py-6 pb-28 sm:max-w-5xl sm:px-6 sm:py-10">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Gratitude</h1>
        <p className="mt-1 text-sm text-zinc-600">Notice the good, gently.</p>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <GratitudeTodayCard
          key={selectedEntry?.id ?? "today"}
          todayDate={initial.todayDate}
          initialEntry={selectedEntry ?? todayEntry}
          onSaved={({ entry, pointsAwarded }) => {
            setEntries((current) => {
              const exists = current.some((item) => item.id === entry.id);
              return exists
                ? current.map((item) => (item.id === entry.id ? entry : item)).sort((a, b) => b.entry_date.localeCompare(a.entry_date))
                : [entry, ...current].sort((a, b) => b.entry_date.localeCompare(a.entry_date));
            });
            if (entry.entry_date === initial.todayDate) setTodayEntry(entry);
            setSelectedEntry(null);
            if (pointsAwarded) showToast("Saved! +5 Tidy Guild pts");
            else showToast("Gratitude saved");
            void refresh();
          }}
        />

        <GratitudeSmileJar entries={entries} initialMemory={initial.randomMemory} />
      </div>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between border-b border-zinc-200 pb-2">
          <h2 className="text-sm font-semibold text-zinc-900">Past gratitude shelf</h2>
          <span className="text-[10px] font-medium tabular-nums text-zinc-500">{entries.length}</span>
        </div>
        {entries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-200 bg-white px-4 py-10 text-center text-sm text-zinc-500">Your gentle memories will collect here.</div>
        ) : (
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {entries.map((entry) => (
              <li key={entry.id} className="rounded-xl border border-zinc-200 bg-white p-3">
                <div className="flex gap-3">
                  {entry.favorite_photo_url ? (
                    <img src={entry.favorite_photo_url} loading="lazy" alt="" className="size-16 shrink-0 rounded-lg border border-zinc-100 bg-zinc-50 object-cover" />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <time className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-medium text-zinc-600">{entry.entry_date}</time>
                      <div className="flex shrink-0 gap-1">
                        <button type="button" onClick={() => setSelectedEntry(entry)} className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100" aria-label="Edit gratitude entry"><Edit3 className="size-3.5" /></button>
                        <button type="button" onClick={() => void removeEntry(entry)} className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-50 hover:text-red-700" aria-label="Delete gratitude entry"><Trash2 className="size-3.5" /></button>
                      </div>
                    </div>
                    {entry.favorite_thing ? <p className="mt-2 text-sm font-medium text-zinc-900">{entry.favorite_thing}</p> : null}
                    {[entry.glimmer_1, entry.glimmer_2, entry.glimmer_3].filter(Boolean).length > 0 ? (
                      <p className="mt-1 line-clamp-2 text-xs text-zinc-600">{[entry.glimmer_1, entry.glimmer_2, entry.glimmer_3].filter(Boolean).join(" · ")}</p>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {toast ? <div role="status" className="fixed bottom-6 left-1/2 z-[90] max-w-sm -translate-x-1/2 rounded-xl border border-zinc-200 bg-zinc-900 px-4 py-3 text-center text-sm font-medium text-white">{toast}</div> : null}
    </main>
  );
}
