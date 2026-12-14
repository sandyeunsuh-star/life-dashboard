"use client";

import { LayoutGrid, List, Plus, Settings2 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import { ManageTagsPanel } from "@/components/memories/manage-tags-panel";
import { MemoryCard } from "@/components/memories/memory-card";
import { MemoryModal } from "@/components/memories/memory-modal";
import { MemoryTagPill } from "@/components/memories/memory-tag-pill";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  createLifeMemoryTag,
  deleteLifeMemoryTag,
  fetchMemoriesSnapshot,
  updateLifeMemoryTag,
} from "@/lib/supabase/queries/memories";
import type { MemoryTagColor } from "@/lib/memories/tag-colors";
import type {
  LifeMemoryRow,
  LifeMemoryTagRow,
  MemoriesSnapshot,
} from "@/lib/supabase/types/memories";

type FilterKey = "all" | "favorites" | string;

export function MemoriesDashboard({ initial }: { initial: MemoriesSnapshot }) {
  const supabase = createBrowserClientInstance();
  const [memories, setMemories] = useState(initial.memories);
  const [tags, setTags] = useState(initial.tags);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [view, setView] = useState<"grid" | "timeline">("grid");
  const [modalMemory, setModalMemory] = useState<LifeMemoryRow | null | undefined>(
    undefined,
  );
  const [manageTagsOpen, setManageTagsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const tagsByName = useMemo(
    () => new Map(tags.map((tag) => [tag.name, tag])),
    [tags],
  );

  const filteredMemories = useMemo(() => {
    let list = memories;
    if (filter === "favorites") {
      list = list.filter((memory) => memory.is_favorite);
    } else if (filter !== "all") {
      list = list.filter((memory) => memory.tags.includes(filter));
    }
    if (view === "timeline") {
      return [...list].sort((a, b) => {
        const dateA = a.memory_date ?? a.updated_at;
        const dateB = b.memory_date ?? b.updated_at;
        return dateB.localeCompare(dateA);
      });
    }
    return list;
  }, [memories, filter, view]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 3600);
  }, []);

  const refresh = useCallback(async () => {
    const result = await fetchMemoriesSnapshot(supabase);
    if (result.data) {
      setMemories(result.data.memories);
      setTags(result.data.tags);
    }
  }, [supabase]);

  async function handleCreateTag(name: string, color: MemoryTagColor) {
    const result = await createLifeMemoryTag(supabase, name, color);
    if (result.error) {
      showToast(formatSupabaseError(result.error));
      return false;
    }
    if (result.data) setTags((current) => [...current, result.data!].sort((a, b) => a.name.localeCompare(b.name)));
    return true;
  }

  async function handleUpdateTag(
    tagId: string,
    patch: { name?: string; color_token?: MemoryTagColor },
  ) {
    const result = await updateLifeMemoryTag(supabase, tagId, patch);
    if (result.error) {
      showToast(formatSupabaseError(result.error));
      return false;
    }
    await refresh();
    return true;
  }

  async function handleDeleteTag(tagId: string) {
    if (!window.confirm("Delete this tag? It will be removed from all memories.")) {
      return false;
    }
    const { error } = await deleteLifeMemoryTag(supabase, tagId);
    if (error) {
      showToast(formatSupabaseError(error));
      return false;
    }
    await refresh();
    if (filter !== "all" && filter !== "favorites") {
      const stillExists = tags.some((tag) => tag.name === filter && tag.id !== tagId);
      if (!stillExists) setFilter("all");
    }
    return true;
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
              Memories
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-stone-600">
              A warm shelf for the chapters you do not want to lose.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setModalMemory(null)}
            className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-stone-800"
          >
            <Plus className="size-4" /> New memory
          </button>
        </div>
      </header>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <MemoryTagPill
            name="All"
            colorToken="stone"
            active={filter === "all"}
            onClick={() => setFilter("all")}
          />
          <MemoryTagPill
            name="Favorites"
            colorToken="amber"
            active={filter === "favorites"}
            onClick={() => setFilter("favorites")}
          />
          {tags.map((tag) => (
            <MemoryTagPill
              key={tag.id}
              name={tag.name}
              colorToken={tag.color_token}
              active={filter === tag.name}
              onClick={() => setFilter(tag.name)}
            />
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setManageTagsOpen((current) => !current)}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            <Settings2 className="size-3.5" /> Manage tags
          </button>
          <button
            type="button"
            onClick={() => setView("grid")}
            className={`rounded-lg p-2 ${view === "grid" ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-100"}`}
            aria-label="Grid view"
          >
            <LayoutGrid className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setView("timeline")}
            className={`rounded-lg p-2 ${view === "timeline" ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-100"}`}
            aria-label="Timeline view"
          >
            <List className="size-4" />
          </button>
        </div>
      </div>

      {manageTagsOpen ? (
        <div className="mb-6">
          <ManageTagsPanel
            tags={tags}
            onCreate={handleCreateTag}
            onUpdate={handleUpdateTag}
            onDelete={handleDeleteTag}
            onClose={() => setManageTagsOpen(false)}
          />
        </div>
      ) : null}

      {filteredMemories.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-[#FFFCF8] px-6 py-16 text-center">
          <p className="font-serif text-lg text-stone-700">No memories here yet.</p>
          <p className="mt-2 text-sm text-stone-500">
            Start with a title and an era — the story can grow over time.
          </p>
          <button
            type="button"
            onClick={() => setModalMemory(null)}
            className="mt-5 rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50"
          >
            Write your first memory
          </button>
        </div>
      ) : view === "grid" ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {filteredMemories.map((memory) => (
            <li key={memory.id}>
              <MemoryCard
                memory={memory}
                tagsByName={tagsByName}
                onOpen={() => setModalMemory(memory)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <ol className="relative space-y-6 border-l border-stone-200 pl-5">
          {filteredMemories.map((memory) => (
            <li key={memory.id} className="relative">
              <span className="absolute -left-[1.35rem] top-4 size-2.5 rounded-full border-2 border-stone-300 bg-[#FAF8F5]" />
              <MemoryCard
                memory={memory}
                tagsByName={tagsByName}
                onOpen={() => setModalMemory(memory)}
              />
            </li>
          ))}
        </ol>
      )}

      <MemoryModal
        open={modalMemory !== undefined}
        memory={modalMemory === undefined ? null : modalMemory}
        tags={tags}
        onClose={() => setModalMemory(undefined)}
        onSaved={(saved) => {
          setMemories((current) => {
            const exists = current.some((item) => item.id === saved.id);
            return exists
              ? current
                  .map((item) => (item.id === saved.id ? saved : item))
                  .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
              : [saved, ...current];
          });
          void refresh();
          showToast("Memory saved");
        }}
        onDeleted={(id) => {
          setMemories((current) => current.filter((item) => item.id !== id));
          showToast("Memory deleted");
        }}
      />

      {toast ? (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-[90] max-w-sm -translate-x-1/2 rounded-xl border border-stone-200 bg-stone-900 px-4 py-3 text-center text-sm font-medium text-white"
        >
          {toast}
        </div>
      ) : null}
    </main>
  );
}