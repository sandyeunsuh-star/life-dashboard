"use client";

import { Check, Trash2, X } from "lucide-react";
import { useState } from "react";

import { MemoryTagPill } from "@/components/memories/memory-tag-pill";
import {
  MEMORY_TAG_COLORS,
  type MemoryTagColor,
} from "@/lib/memories/tag-colors";
import type { LifeMemoryTagRow } from "@/lib/supabase/types/memories";

type ManageTagsPanelProps = {
  tags: LifeMemoryTagRow[];
  onCreate: (name: string, color: MemoryTagColor) => Promise<boolean>;
  onUpdate: (
    tagId: string,
    patch: { name?: string; color_token?: MemoryTagColor },
  ) => Promise<boolean>;
  onDelete: (tagId: string) => Promise<boolean>;
  onClose: () => void;
};

export function ManageTagsPanel({
  tags,
  onCreate,
  onUpdate,
  onDelete,
  onClose,
}: ManageTagsPanelProps) {
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<MemoryTagColor>("stone");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState<MemoryTagColor>("stone");
  const [busy, setBusy] = useState(false);

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    if (!newName.trim() || busy) return;
    setBusy(true);
    const ok = await onCreate(newName, newColor);
    setBusy(false);
    if (ok) {
      setNewName("");
      setNewColor("stone");
    }
  }

  function startEdit(tag: LifeMemoryTagRow) {
    setEditingId(tag.id);
    setEditName(tag.name);
    setEditColor(tag.color_token);
  }

  async function saveEdit(tagId: string) {
    if (!editName.trim() || busy) return;
    setBusy(true);
    const ok = await onUpdate(tagId, { name: editName, color_token: editColor });
    setBusy(false);
    if (ok) setEditingId(null);
  }

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-lg">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-stone-900">Manage tags</h3>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
          aria-label="Close tag editor"
        >
          <X className="size-4" />
        </button>
      </div>

      <form onSubmit={handleCreate} className="mb-4 flex flex-wrap gap-2">
        <input
          type="text"
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          placeholder="New tag name"
          className="min-w-[8rem] flex-1 rounded-lg border border-stone-200 px-3 py-2 text-sm"
        />
        <select
          value={newColor}
          onChange={(event) => setNewColor(event.target.value as MemoryTagColor)}
          className="rounded-lg border border-stone-200 px-2 py-2 text-sm"
          aria-label="Tag color"
        >
          {MEMORY_TAG_COLORS.map((color) => (
            <option key={color} value={color}>
              {color}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={busy || !newName.trim()}
          className="rounded-lg bg-stone-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          + Tag
        </button>
      </form>

      <ul className="max-h-56 space-y-2 overflow-y-auto">
        {tags.length === 0 ? (
          <li className="text-sm text-stone-500">No tags yet.</li>
        ) : (
          tags.map((tag) => (
            <li
              key={tag.id}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-stone-100 bg-stone-50/50 px-2 py-2"
            >
              {editingId === tag.id ? (
                <>
                  <input
                    type="text"
                    value={editName}
                    onChange={(event) => setEditName(event.target.value)}
                    className="min-w-0 flex-1 rounded-md border border-stone-200 px-2 py-1 text-sm"
                  />
                  <select
                    value={editColor}
                    onChange={(event) =>
                      setEditColor(event.target.value as MemoryTagColor)
                    }
                    className="rounded-md border border-stone-200 px-2 py-1 text-sm"
                  >
                    {MEMORY_TAG_COLORS.map((color) => (
                      <option key={color} value={color}>
                        {color}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void saveEdit(tag.id)}
                    className="rounded-md p-1.5 text-emerald-700 hover:bg-emerald-50"
                    aria-label="Save tag"
                  >
                    <Check className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="rounded-md p-1.5 text-stone-500 hover:bg-stone-100"
                    aria-label="Cancel edit"
                  >
                    <X className="size-4" />
                  </button>
                </>
              ) : (
                <>
                  <MemoryTagPill name={tag.name} colorToken={tag.color_token} />
                  <button
                    type="button"
                    onClick={() => startEdit(tag)}
                    className="text-xs font-medium text-stone-600 hover:text-stone-900"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDelete(tag.id)}
                    className="ml-auto rounded-md p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-700"
                    aria-label={`Delete tag ${tag.name}`}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </>
              )}
            </li>
          ))
        )}
      </ul>
    </div>
  );
}