"use client";

import {
  Film,
  MonitorPlay,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Tv,
} from "lucide-react";
import { useMemo, useState } from "react";

import { WatchListModal } from "@/app/watch-list/watch-list-modal";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  deleteWatchListItem,
  updateWatchListItem,
} from "@/lib/supabase/queries/watch-list";
import { removeWatchListPoster } from "@/lib/supabase/storage/watch-list";
import {
  type WatchListItem,
  type WatchListMediaType,
  type WatchListSnapshot,
  type WatchListStatus,
} from "@/lib/supabase/types/watch-list";

type MediaFilter = "all" | WatchListMediaType;

const STATUS_TABS: { status: WatchListStatus; label: string }[] = [
  { status: "watching", label: "Watching" },
  { status: "up_next", label: "Up Next" },
  { status: "watched", label: "Watched" },
  { status: "dropped", label: "Dropped" },
];
const PLATFORM_PRESETS = [
  "Netflix",
  "Disney+",
  "Apple TV+",
  "Coupang Play",
  "Tving",
  "Viki",
  "Theater",
];
const cardClass =
  "overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm";
const pillClass =
  "whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition";

function formatProgress(value: string | null) {
  if (!value) return null;
  return value.replace(/\s*[·.]\s*/g, " · ").trim();
}

function nextEpisode(value: string | null) {
  if (!value) return "S1 · E1";
  const match = value.match(/^\s*S(\d+)\s*[·.]?\s*E(\d+)\s*$/i);
  if (!match) return value;
  return `S${match[1]} · E${Number(match[2]) + 1}`;
}

function WatchPoster({ item }: { item: WatchListItem }) {
  return (
    <div className="relative aspect-[2/3] overflow-hidden bg-zinc-100">
      {item.poster_url ? (
        // Poster URLs may come from user-provided external links.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={item.poster_url}
          alt={`${item.title} poster`}
          loading="lazy"
          className="size-full object-cover transition duration-300 group-hover:scale-[1.02]"
        />
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-2 text-zinc-400">
          {item.media_type === "tv" ? (
            <Tv className="size-9" aria-hidden="true" />
          ) : (
            <Film className="size-9" aria-hidden="true" />
          )}
          <span className="max-w-[80%] line-clamp-2 text-center text-xs text-zinc-500">
            {item.title}
          </span>
        </div>
      )}
      <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-1 text-[10px] font-medium text-zinc-700 shadow-sm">
        {item.media_type === "tv" ? (
          <Tv className="size-3" aria-hidden="true" />
        ) : (
          <Film className="size-3" aria-hidden="true" />
        )}
        {item.media_type === "tv" ? "TV Show" : "Movie"}
      </span>
    </div>
  );
}

export function WatchListDashboard({
  initial,
}: {
  initial: WatchListSnapshot;
}) {
  const supabase = createBrowserClientInstance();
  const [items, setItems] = useState(initial.items);
  const [activeStatus, setActiveStatus] =
    useState<WatchListStatus>("watching");
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>("all");
  const [platformFilter, setPlatformFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<WatchListItem | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [editingProgressId, setEditingProgressId] = useState<string | null>(
    null,
  );
  const [progressDraft, setProgressDraft] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const platforms = useMemo(
    () =>
      [
        "All",
        ...new Set([
          ...PLATFORM_PRESETS,
          ...items
            .map((item) => item.platform?.trim())
            .filter((platform): platform is string => Boolean(platform)),
        ]),
      ],
    [items],
  );
  const visibleItems = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return items
      .filter((item) => item.status === activeStatus)
      .filter(
        (item) => mediaFilter === "all" || item.media_type === mediaFilter,
      )
      .filter(
        (item) =>
          platformFilter === "All" || item.platform === platformFilter,
      )
      .filter((item) => {
        if (!normalizedSearch) return true;
        return [
          item.title,
          item.platform,
          item.recommended_by,
          item.notes,
        ]
          .filter(Boolean)
          .some((value) => value!.toLocaleLowerCase().includes(normalizedSearch));
      })
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [activeStatus, items, mediaFilter, platformFilter, search]);

  function replaceItem(updated: WatchListItem) {
    setItems((current) => {
      const exists = current.some((item) => item.id === updated.id);
      return exists
        ? current.map((item) => (item.id === updated.id ? updated : item))
        : [updated, ...current];
    });
  }

  async function changeStatus(item: WatchListItem, status: WatchListStatus) {
    setBusyItemId(item.id);
    setErrorMessage("");
    const result = await updateWatchListItem(supabase, item.id, { status });
    if (result.error || !result.data) {
      setErrorMessage(formatSupabaseError(result.error));
    } else {
      replaceItem(result.data);
    }
    setBusyItemId(null);
  }

  async function saveProgress(item: WatchListItem, progress: string) {
    setBusyItemId(item.id);
    setErrorMessage("");
    const result = await updateWatchListItem(supabase, item.id, {
      season_episode: progress,
    });
    if (result.error || !result.data) {
      setErrorMessage(formatSupabaseError(result.error));
    } else {
      replaceItem(result.data);
      setEditingProgressId(null);
    }
    setBusyItemId(null);
  }

  async function handleDelete(item: WatchListItem) {
    if (!window.confirm(`Delete “${item.title}” from your Watch List?`)) return;
    setBusyItemId(item.id);
    setErrorMessage("");
    const result = await deleteWatchListItem(supabase, item.id);
    if (result.error || !result.data) {
      setErrorMessage(formatSupabaseError(result.error));
      setBusyItemId(null);
      return;
    }
    setItems((current) => current.filter((entry) => entry.id !== item.id));
    if (result.data.poster_path) {
      const { error } = await removeWatchListPoster(
        supabase,
        result.data.poster_path,
      );
      if (error) {
        setErrorMessage(
          `Title deleted, but its poster could not be removed: ${formatSupabaseError(error)}`,
        );
      }
    }
    setBusyItemId(null);
  }

  function closeModal() {
    setModalOpen(false);
    setEditingItem(null);
  }

  const filteredPlatform = platforms.includes(platformFilter)
    ? platformFilter
    : "All";

  return (
    <main className="min-h-full bg-zinc-50 px-4 py-8 text-zinc-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-col gap-5 border-b border-zinc-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">
              Creative &amp; Media
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-900">
              Watch List
            </h1>
            <p className="mt-1.5 text-sm text-zinc-500">
              TV shows, films &amp; screen queue
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingItem(null);
              setModalOpen(true);
              setErrorMessage("");
            }}
            className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-700 sm:self-auto"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add Title
          </button>
        </header>

        <section
          className="mt-5 space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5"
          aria-label="Watch List filters"
        >
          <label className="relative block max-w-xl">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 size-4 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-10 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-zinc-400"
              placeholder="Search titles, platforms, notes…"
              aria-label="Search Watch List"
            />
          </label>

          <div className="flex flex-col gap-3 border-t border-zinc-100 pt-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex flex-wrap gap-2" aria-label="Media type filter">
              {(
                [
                  ["all", "All"],
                  ["tv", "TV Shows"],
                  ["movie", "Movies"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setMediaFilter(value)}
                  aria-pressed={mediaFilter === value}
                  className={`${pillClass} ${
                    mediaFilter === value
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex min-w-0 flex-wrap gap-2" aria-label="Platform filter">
              {platforms.map((platform) => (
                <button
                  key={platform}
                  type="button"
                  onClick={() => setPlatformFilter(platform)}
                  aria-pressed={filteredPlatform === platform}
                  className={`${pillClass} ${
                    filteredPlatform === platform
                      ? "border-zinc-300 bg-zinc-100 text-zinc-900"
                      : "border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50"
                  }`}
                >
                  {platform}
                </button>
              ))}
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Watch List status"
            className="flex gap-1 overflow-x-auto border-t border-zinc-100 pt-3"
          >
            {STATUS_TABS.map((tab) => {
              const count = items.filter(
                (item) => item.status === tab.status,
              ).length;
              const selected = activeStatus === tab.status;
              return (
                <button
                  key={tab.status}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveStatus(tab.status)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    selected
                      ? "bg-zinc-100 text-zinc-900"
                      : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-800"
                  }`}
                >
                  {tab.label}
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                      selected
                        ? "bg-white text-zinc-700"
                        : "bg-zinc-100 text-zinc-500"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {errorMessage ? (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {errorMessage}
          </p>
        ) : null}

        {visibleItems.length ? (
          <section
            className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            aria-label={`${STATUS_TABS.find((tab) => tab.status === activeStatus)?.label} titles`}
          >
            {visibleItems.map((item) => {
              const busy = busyItemId === item.id;
              return (
                <article key={item.id} className={`${cardClass} group`}>
                  <WatchPoster item={item} />
                  <div className="p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-zinc-900">
                        {item.title}
                      </h2>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem(item);
                            setModalOpen(true);
                            setErrorMessage("");
                          }}
                          className="rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-800"
                          aria-label={`Edit ${item.title}`}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item)}
                          disabled={busy}
                          className="rounded-md p-1.5 text-zinc-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                          aria-label={`Delete ${item.title}`}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 flex min-h-6 flex-wrap items-center gap-1.5">
                      {item.platform ? (
                        <span className="rounded-full bg-zinc-100 px-2 py-1 text-[10px] font-medium text-zinc-600">
                          {item.platform}
                        </span>
                      ) : null}
                      {item.rating ? (
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-[10px] font-medium text-amber-800"
                          aria-label={`${item.rating} out of 5 stars`}
                        >
                          <Star
                            className="size-3 fill-amber-400 text-amber-500"
                            aria-hidden="true"
                          />
                          {item.rating}
                        </span>
                      ) : null}
                    </div>

                    {item.media_type === "tv" ? (
                      <div className="mt-3 min-h-8">
                        {editingProgressId === item.id ? (
                          <form
                            className="flex items-center gap-1.5"
                            onSubmit={(event) => {
                              event.preventDefault();
                              void saveProgress(item, progressDraft);
                            }}
                          >
                            <input
                              autoFocus
                              value={progressDraft}
                              onChange={(event) =>
                                setProgressDraft(event.target.value)
                              }
                              onKeyDown={(event) => {
                                if (event.key === "Escape") {
                                  setEditingProgressId(null);
                                }
                              }}
                              className="h-8 min-w-0 flex-1 rounded-md border border-zinc-200 px-2 text-xs outline-none focus:border-zinc-400"
                              aria-label={`${item.title} season and episode`}
                              placeholder="S2 · E4"
                            />
                            <button
                              type="submit"
                              disabled={busy}
                              className="h-8 rounded-md bg-zinc-900 px-2 text-[10px] font-medium text-white disabled:opacity-50"
                            >
                              Save
                            </button>
                          </form>
                        ) : (
                          <div className="flex items-center gap-1.5 text-xs text-zinc-600">
                            <MonitorPlay
                              className="size-3.5 text-zinc-400"
                              aria-hidden="true"
                            />
                            <span>{formatProgress(item.season_episode) ?? "Progress not set"}</span>
                            {item.status === "watching" ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void saveProgress(item, nextEpisode(item.season_episode))
                                  }
                                  disabled={busy}
                                  className="ml-auto rounded-md border border-zinc-200 px-2 py-1 text-[10px] font-medium text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-50"
                                >
                                  +1 Ep
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setProgressDraft(item.season_episode ?? "");
                                    setEditingProgressId(item.id);
                                  }}
                                  className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
                                  aria-label={`Edit episode progress for ${item.title}`}
                                >
                                  <Pencil className="size-3" aria-hidden="true" />
                                </button>
                              </>
                            ) : null}
                          </div>
                        )}
                      </div>
                    ) : null}

                    {item.recommended_by ? (
                      <p className="mt-2 truncate text-[11px] text-zinc-500">
                        <span className="font-medium text-zinc-700">Recommended by</span>{" "}
                        {item.recommended_by}
                      </p>
                    ) : null}
                    {item.notes ? (
                      <p className="mt-2 line-clamp-2 min-h-8 text-xs leading-relaxed text-zinc-500">
                        {item.notes}
                      </p>
                    ) : (
                      <div className="mt-2 min-h-8" />
                    )}

                    <div className="mt-3 flex flex-wrap gap-2 border-t border-zinc-100 pt-3">
                      {item.status !== "watching" ? (
                        <button
                          type="button"
                          onClick={() => void changeStatus(item, "watching")}
                          disabled={busy}
                          className="inline-flex h-8 items-center justify-center rounded-lg bg-zinc-900 px-2.5 text-[11px] font-medium text-white transition hover:bg-zinc-700 disabled:opacity-50"
                        >
                          Start Watching
                        </button>
                      ) : null}
                      {item.status !== "watched" ? (
                        <button
                          type="button"
                          onClick={() => void changeStatus(item, "watched")}
                          disabled={busy}
                          className="inline-flex h-8 items-center justify-center rounded-lg border border-zinc-200 px-2.5 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
                        >
                          Mark Watched
                        </button>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        ) : (
          <div className="mt-5 rounded-2xl border border-dashed border-zinc-300 bg-white px-5 py-14 text-center">
            <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-zinc-100 text-zinc-500">
              <Tv className="size-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-sm font-semibold text-zinc-900">
              {search || mediaFilter !== "all" || filteredPlatform !== "All"
                ? "No titles match these filters"
                : activeStatus === "watching"
                  ? "Nothing playing right now"
                  : `No ${STATUS_TABS.find((tab) => tab.status === activeStatus)?.label.toLowerCase()} titles yet`}
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              {search || mediaFilter !== "all" || filteredPlatform !== "All"
                ? "Try a different search or filter."
                : "Add a show or movie to keep your screen queue close."}
            </p>
            {!items.length ? (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add your first title
              </button>
            ) : null}
          </div>
        )}
      </div>

      {modalOpen ? (
        <WatchListModal
          item={editingItem}
          onClose={closeModal}
          onSaved={(saved) => {
            replaceItem(saved);
            closeModal();
          }}
        />
      ) : null}
    </main>
  );
}
