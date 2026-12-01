"use client";

import { ArrowDownToLine, Check, Plus, ExternalLink } from "lucide-react";
import { useMemo, useState } from "react";

import { AdventureModal } from "@/app/adventures/adventure-modal";
import { SEOUL_LINES } from "@/lib/adventures/lines";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { deleteAdventure, upsertAdventure } from "@/lib/supabase/queries/adventures";
import type { AdventureRow } from "@/lib/supabase/types/adventures";
import { todayLocalDateIso } from "@/lib/tidy/backdate-dates";

function formatStamp(date: string | null) {
  if (!date) return "DATE TBD";
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }).toUpperCase();
}

function stationLines(entry: AdventureRow) {
  if (entry.subway_lines?.length) return entry.subway_lines;
  return entry.subway_line ? [entry.subway_line] : [];
}

function KoreanSubheader({ hangul }: { hangul: string | null }) {
  if (!hangul) return null;
  return (
    <p
      className="mt-0.5 font-sans text-xs font-medium tracking-normal text-stone-500 sm:text-sm"
      style={{ fontFamily: "'Pretendard', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif" }}
    >
      {hangul}
    </p>
  );
}

function LineBadges({ entry }: { entry: AdventureRow }) {
  const lines = entry.subway_lines?.length ? entry.subway_lines : entry.subway_line ? [entry.subway_line] : [];
  return (
    <span className="flex items-center gap-1.5">
      {lines.map((lineName) => {
        const line = SEOUL_LINES.find((item) => item.name === lineName);
        return (
          <span key={lineName} title={lineName} className="flex size-7 shrink-0 items-center justify-center rounded-full border border-white/80 text-[10px] font-semibold text-white shadow-sm" style={{ backgroundColor: line?.color ?? entry.line_color }}>
            {line?.short ?? "?"}
          </span>
        );
      })}
    </span>
  );
}

export function AdventuresDashboard({ initialEntries }: { initialEntries: AdventureRow[] }) {
  const supabase = createBrowserClientInstance();
  const [entries, setEntries] = useState<AdventureRow[]>(initialEntries);
  const [lineFilter, setLineFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState<"all" | "visited" | "upcoming">("all");
  const [dateSort, setDateSort] = useState<"newest" | "oldest">("newest");
  const [view, setView] = useState<"archive" | "spread">("archive");
  const [modalEntry, setModalEntry] = useState<AdventureRow | null | "new">(null);
  const [markingVisitedId, setMarkingVisitedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const chronologicalEntries = useMemo(() => {
    return entries.filter((entry) => entry.status === "visited").sort((a, b) => {
      const dateCompare = (a.visit_date ?? "").localeCompare(b.visit_date ?? "");
      if (dateCompare !== 0) return dateCompare;
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });
  }, [entries]);

  const stopNumbers = useMemo(() => {
    const map = new Map<string, number>();
    chronologicalEntries.forEach((entry, index) => map.set(entry.id, index + 1));
    return map;
  }, [chronologicalEntries]);

  const filtered = useMemo(() => {
    const matches = entries.filter((entry) => {
      const matchesLine =
        lineFilter === "All" || stationLines(entry).includes(lineFilter);
      const matchesStatus =
        statusFilter === "all" || entry.status === statusFilter;
      return matchesLine && matchesStatus;
    });
    return matches.sort((a, b) => {
      const dateCompare = (a.visit_date ?? "").localeCompare(b.visit_date ?? "");
      const tieCompare = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (dateSort === "newest") {
        return dateCompare !== 0 ? -dateCompare : -tieCompare;
      }
      return dateCompare !== 0 ? dateCompare : tieCompare;
    });
  }, [entries, lineFilter, statusFilter, dateSort]);

  const upcomingEntries = useMemo(
    () =>
      filtered
        .filter((entry) => entry.status === "upcoming")
        .sort((a, b) => {
          const dateA = a.visit_date ?? "9999-12-31";
          const dateB = b.visit_date ?? "9999-12-31";
          const dateCompare = dateA.localeCompare(dateB);
          return dateCompare || a.created_at.localeCompare(b.created_at);
        }),
    [filtered],
  );
  const visitedFilteredEntries = useMemo(
    () => filtered.filter((entry) => entry.status === "visited"),
    [filtered],
  );
  const spreadEntries = visitedFilteredEntries;

  const visitedEntries = entries.filter((entry) => entry.status === "visited");
  const uniqueStations = new Set(visitedEntries.map((entry) => entry.station_name.trim().toLowerCase())).size;
  const uniqueLines = new Set(visitedEntries.flatMap((entry) => stationLines(entry))).size;
  const visibleEntryCount =
    view === "archive"
      ? upcomingEntries.length + visitedFilteredEntries.length
      : spreadEntries.length;

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 4200);
  }

  async function removeEntry(entry: AdventureRow) {
    if (!window.confirm("Delete this station log?")) return;
    const { error } = await deleteAdventure(supabase, entry.id);
    if (error) {
      showToast(formatSupabaseError(error));
      return;
    }
    setEntries((current) => current.filter((item) => item.id !== entry.id));
    setModalEntry(null);
  }

  async function markVisited(entry: AdventureRow) {
    setMarkingVisitedId(entry.id);
    const { data, error } = await upsertAdventure(supabase, {
      id: entry.id,
      status: "visited",
      station_name: entry.station_name,
      hangul: entry.hangul,
      subway_line: entry.subway_line,
      subway_lines: entry.subway_lines,
      line_color: entry.line_color,
      visit_date: entry.visit_date ?? todayLocalDateIso(),
      favorite_find: entry.favorite_find,
      field_notes: entry.field_notes,
      drive_url: entry.drive_url,
      photo_urls: entry.photo_urls,
      photo_captions: entry.photo_captions,
    });
    setMarkingVisitedId(null);
    if (error || !data) {
      showToast(formatSupabaseError(error));
      return;
    }
    setEntries((current) =>
      current.map((item) => (item.id === data.id ? data : item)),
    );
    showToast(`${entry.station_name} marked visited`);
  }

  function exportBook() {
    const ordered = entries.filter((entry) => entry.status === "visited").sort((a, b) => {
      const dateCompare = (a.visit_date ?? "").localeCompare(b.visit_date ?? "");
      const tieCompare = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (dateSort === "newest") {
        return dateCompare !== 0 ? -dateCompare : -tieCompare;
      }
      return dateCompare !== 0 ? dateCompare : tieCompare;
    });
    const markdown = ordered.map((entry) => {
      const photos = entry.photo_urls.map((url, photoIndex) => `- Photo ${photoIndex + 1}: ${entry.photo_captions[photoIndex] || ""}\n  ${url}`).join("\n");
      return `# STOP NO. ${String(stopNumbers.get(entry.id) ?? 0).padStart(2, "0")} — ${entry.station_name}${entry.hangul ? `\n${entry.hangul}` : ""}\n\n**Lines:** ${stationLines(entry).join(" / ")}\n**Date:** ${entry.visit_date}\n**Favorite find:** ${entry.favorite_find || ""}\n\n${entry.field_notes || ""}\n\n**Google Drive:** ${entry.drive_url || ""}\n\n## Photo strip\n${photos || "No photos"}`;
    }).join("\n\n---\n\n");

    const bundle = {
      project: "Seoul Subway Platform Roulette",
      exported_at: new Date().toISOString(),
      stations: ordered.map((entry) => ({
        ...entry,
        stop_number: stopNumbers.get(entry.id) ?? 0,
      })),
      photobook_markdown: markdown,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `seoul-subway-photobook-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    showToast("Photobook bundle exported");
  }

  return (
    <main className="mx-auto w-full max-w-full overflow-x-hidden bg-[#F7F5F2] px-3 py-6 pb-28 sm:max-w-6xl sm:px-6 sm:py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-stone-500">Seoul · archive in progress</p>
          <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight text-zinc-900">Adventures</h1>
          <p className="mt-1 font-serif text-sm italic text-stone-600">Platform roulette, station stories &amp; small finds</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={exportBook} className="inline-flex h-10 items-center gap-2 rounded-lg border border-stone-200/90 bg-[#FCFBF9] px-3.5 text-sm font-medium text-zinc-800 hover:bg-white"><ArrowDownToLine className="size-4" /> Export Book</button>
          <button type="button" onClick={() => setModalEntry("new")} className="inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800"><Plus className="size-4" /> Add station</button>
        </div>
      </header>

      <section className="mt-6 rounded-xl border border-stone-200/90 bg-[#FCFBF9] px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div><span className="font-mono text-[9px] uppercase tracking-[0.18em] text-stone-400">Stations visited</span><p className="mt-0.5 font-serif text-xl text-zinc-900">{uniqueStations}</p></div>
          <div className="h-8 w-px bg-stone-200" />
          <div><span className="font-mono text-[9px] uppercase tracking-[0.18em] text-stone-400">Lines explored</span><p className="mt-0.5 font-serif text-xl text-zinc-900">{uniqueLines}</p></div>
          <div className="ml-auto flex max-w-full flex-wrap gap-1.5">
            {["All", ...SEOUL_LINES.map((line) => line.name)].map((lineName) => {
              const line = SEOUL_LINES.find((item) => item.name === lineName);
              return (
                <button key={lineName} type="button" onClick={() => setLineFilter(lineName)} className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[10px] font-medium ${lineFilter === lineName ? "border-zinc-900 bg-zinc-900 text-white" : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"}`}>
                  {line ? <span className="size-2.5 rounded-full" style={{ backgroundColor: line.color }} /> : null}{lineName}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-stone-200/90 bg-[#FCFBF9] p-1">
          <button type="button" onClick={() => setView("archive")} className={`rounded-md px-3 py-1.5 text-xs font-medium ${view === "archive" ? "bg-zinc-900 text-white" : "text-stone-600"}`}>Archive stream</button>
          <button type="button" onClick={() => setView("spread")} className={`rounded-md px-3 py-1.5 text-xs font-medium ${view === "spread" ? "bg-zinc-900 text-white" : "text-stone-600"}`}>Photobook spread</button>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div className="inline-flex rounded-lg border border-stone-200/90 bg-[#FCFBF9] p-1">
            {(["all", "visited", "upcoming"] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setStatusFilter(filter)}
                aria-pressed={statusFilter === filter}
                className={`rounded-md px-2.5 py-1 text-[10px] font-medium capitalize ${
                  statusFilter === filter
                    ? "bg-zinc-900 text-white"
                    : "text-stone-600 hover:text-zinc-900"
                }`}
              >
                {filter === "all" ? "All" : filter}
              </button>
            ))}
          </div>
          <div className="inline-flex rounded-lg border border-stone-200/90 bg-[#FCFBF9] p-1">
            <button type="button" onClick={() => setDateSort("newest")} className={`rounded-md px-2.5 py-1 text-[10px] font-medium ${dateSort === "newest" ? "bg-zinc-900 text-white" : "text-stone-600 hover:text-zinc-900"}`}>Newest first</button>
            <button type="button" onClick={() => setDateSort("oldest")} className={`rounded-md px-2.5 py-1 text-[10px] font-medium ${dateSort === "oldest" ? "bg-zinc-900 text-white" : "text-stone-600 hover:text-zinc-900"}`}>Oldest first</button>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-stone-400">{visibleEntryCount} stops</span>
        </div>
      </div>

      {visibleEntryCount === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-stone-200/90 bg-[#FCFBF9] px-4 py-16 text-center">
          <p className="font-serif text-lg text-stone-600">
            {view === "spread"
              ? "No visited station logs to preview."
              : statusFilter === "upcoming"
                ? "No upcoming station plans yet."
                : statusFilter === "visited"
                  ? "No visited station logs yet."
                  : "No station logs yet."}
          </p>
          <button type="button" onClick={() => setModalEntry("new")} className="mt-3 text-sm font-medium text-zinc-800 underline underline-offset-4">Add a station</button>
        </div>
      ) : view === "archive" ? (
        <div className="mt-5 space-y-5">
          {upcomingEntries.length > 0 ? (
            <section className="space-y-3">
              <div className="flex items-end justify-between gap-3 px-1">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-stone-500">Upcoming Stops</p>
                  <p className="mt-1 font-serif text-sm italic text-stone-500">Plans waiting in the wings</p>
                </div>
                <span className="rounded-full border border-stone-200/90 bg-[#FCFBF9] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-stone-500">
                  {upcomingEntries.length} queued
                </span>
              </div>
              {upcomingEntries.map((entry) => (
                <article key={entry.id} onClick={() => setModalEntry(entry)} className="cursor-pointer rounded-xl border border-stone-200/90 bg-[#FCFBF9] p-5 transition hover:border-stone-300">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="flex flex-wrap items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-stone-500">
                        <span className="rounded-full border border-amber-200 bg-amber-50/70 px-2 py-1 text-amber-800">Upcoming</span>
                        <span>{stationLines(entry).map((lineName) => `LINE ${SEOUL_LINES.find((line) => line.name === lineName)?.short ?? lineName}`).join(" / ")}</span>
                        <span>· {entry.visit_date ? `TARGET ${formatStamp(entry.visit_date)}` : "DATE TBD"}</span>
                      </p>
                      <div className="mt-4 flex items-center gap-2">
                        <h2 className="font-serif text-xl font-medium leading-tight text-zinc-900 sm:text-2xl">{entry.station_name}</h2>
                        <LineBadges entry={entry} />
                      </div>
                      <KoreanSubheader hangul={entry.hangul} />
                    </div>
                    <button
                      type="button"
                      disabled={markingVisitedId === entry.id}
                      onClick={(event) => {
                        event.stopPropagation();
                        void markVisited(entry);
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 text-xs font-medium text-stone-700 transition hover:border-emerald-300 hover:bg-emerald-50/70 hover:text-emerald-800 disabled:opacity-50"
                    >
                      <Check className="size-3.5" aria-hidden />
                      {markingVisitedId === entry.id ? "Updating…" : "Mark Visited ✓"}
                    </button>
                  </div>
                  {entry.favorite_find ? <p className="mt-4 border-l-2 border-stone-300 pl-3 font-serif text-sm italic text-stone-700">{entry.favorite_find}</p> : null}
                  {entry.field_notes ? <p className="mt-3 max-w-2xl text-sm leading-relaxed text-stone-700">{entry.field_notes}</p> : null}
                  {entry.drive_url ? <a href={entry.drive_url} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-stone-600 hover:text-zinc-900"><ExternalLink className="size-3" /> Google Drive album</a> : null}
                  {entry.photo_urls.length > 0 ? <div className="mt-4 flex flex-wrap gap-3">{entry.photo_urls.map((url, photoIndex) => <figure key={`${url}-${photoIndex}`} className="w-32 bg-white p-2 pb-4 shadow-sm ring-1 ring-stone-200"><img src={url} loading="lazy" alt="" className="aspect-[4/5] w-full object-cover" /><figcaption className="mt-2 min-h-6 text-[10px] leading-tight text-stone-600">{entry.photo_captions[photoIndex]}</figcaption></figure>)}</div> : null}
                </article>
              ))}
            </section>
          ) : null}
          {visitedFilteredEntries.length > 0 ? (
            <section className="space-y-4">
              {upcomingEntries.length > 0 ? (
                <p className="px-1 font-mono text-[10px] uppercase tracking-[0.2em] text-stone-500">Visited Stops</p>
              ) : null}
              {visitedFilteredEntries.map((entry) => (
                <article key={entry.id} onClick={() => setModalEntry(entry)} className="cursor-pointer rounded-xl border border-stone-200/90 bg-[#FCFBF9] p-5 transition hover:border-stone-300">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div>
                        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-stone-500">STOP NO. {String(stopNumbers.get(entry.id) ?? 0).padStart(2, "0")} · {stationLines(entry).map((lineName) => `LINE ${SEOUL_LINES.find((line) => line.name === lineName)?.short ?? lineName}`).join(" / ")} · {formatStamp(entry.visit_date)}</p>
                        <div className="mt-5 flex items-center gap-2">
                          <h2 className="font-serif text-xl font-medium leading-tight text-zinc-900 sm:text-2xl">{entry.station_name}</h2>
                          <LineBadges entry={entry} />
                        </div>
                        <KoreanSubheader hangul={entry.hangul} />
                      </div>
                    </div>
                  </div>
                  {entry.favorite_find ? <p className="mt-4 border-l-2 border-stone-300 pl-3 font-serif text-sm italic text-stone-700">{entry.favorite_find}</p> : null}
                  {entry.field_notes ? <p className="mt-3 max-w-2xl text-sm leading-relaxed text-stone-700">{entry.field_notes}</p> : null}
                  {entry.drive_url ? <a href={entry.drive_url} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-stone-600 hover:text-zinc-900"><ExternalLink className="size-3" /> Google Drive album</a> : null}
                  {entry.photo_urls.length > 0 ? <div className="mt-4 flex flex-wrap gap-3">{entry.photo_urls.map((url, photoIndex) => <figure key={`${url}-${photoIndex}`} className="w-32 bg-white p-2 pb-4 shadow-sm ring-1 ring-stone-200"><img src={url} loading="lazy" alt="" className="aspect-[4/5] w-full object-cover" /><figcaption className="mt-2 min-h-6 text-[10px] leading-tight text-stone-600">{entry.photo_captions[photoIndex]}</figcaption></figure>)}</div> : null}
                </article>
              ))}
            </section>
          ) : null}
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {spreadEntries.map((entry) => (
            <article key={entry.id} onClick={() => setModalEntry(entry)} className="grid cursor-pointer overflow-hidden rounded-xl border border-stone-200/90 bg-[#FCFBF9] md:grid-cols-2">
              <section className="min-h-72 border-b border-stone-200/90 p-7 md:border-b-0 md:border-r">
                <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-stone-500">STOP NO. {String(stopNumbers.get(entry.id) ?? 0).padStart(2, "0")} · {stationLines(entry).map((lineName) => `LINE ${SEOUL_LINES.find((line) => line.name === lineName)?.short ?? lineName}`).join(" / ")} · {formatStamp(entry.visit_date)}</p>
                <div className="mt-5 flex items-center gap-2">
                  <h2 className="font-serif text-xl font-medium leading-tight text-zinc-900 sm:text-2xl">{entry.station_name}</h2>
                  <LineBadges entry={entry} />
                </div>
                <KoreanSubheader hangul={entry.hangul} />
                {entry.favorite_find ? <p className="mt-5 border-l-2 border-stone-300 pl-3 font-serif italic text-stone-700">“{entry.favorite_find}”</p> : null}
                {entry.field_notes ? <p className="mt-5 text-sm leading-7 text-stone-700">{entry.field_notes}</p> : null}
              </section>
              <section className="grid min-h-72 grid-cols-2 gap-2 p-4">
                {entry.photo_urls.slice(0, 4).map((url, photoIndex) => (
                  <figure key={`${url}-${photoIndex}`} className="relative overflow-hidden bg-white p-2 shadow-sm ring-1 ring-stone-200"><img src={url} loading="lazy" alt="" className="h-full max-h-48 w-full object-cover" /><figcaption className="mt-1 text-[9px] leading-tight text-stone-500">{entry.photo_captions[photoIndex]}</figcaption></figure>
                ))}
                {entry.photo_urls.length === 0 ? <div className="col-span-2 flex items-center justify-center border border-dashed border-stone-200 text-xs text-stone-400">Photo strip open</div> : null}
              </section>
            </article>
          ))}
        </div>
      )}

      <AdventureModal
        open={modalEntry !== null}
        entry={modalEntry === "new" ? null : modalEntry}
        onClose={() => setModalEntry(null)}
        onSaved={(saved) => setEntries((current) => {
          const exists = current.some((entry) => entry.id === saved.id);
          return exists ? current.map((entry) => entry.id === saved.id ? saved : entry) : [saved, ...current];
        })}
        onDeleted={(entry) => void removeEntry(entry)}
      />

      {toast ? <div role="status" className="fixed bottom-6 left-1/2 z-[90] -translate-x-1/2 rounded-xl border border-zinc-200 bg-zinc-900 px-4 py-3 text-sm font-medium text-white">{toast}</div> : null}
    </main>
  );
}
