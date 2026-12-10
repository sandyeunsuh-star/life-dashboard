"use client";

import { Pencil, Plus, X } from "lucide-react";
import { useState } from "react";

import { TidyIconBadge, TidyIconPicker } from "@/app/tidy-guild/tidy-icon-picker";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  createTidyCategory,
  editTidyCategory,
} from "@/lib/supabase/queries/tidy-categories";
import type { TidyCategory, TidyCategoryColor } from "@/lib/supabase/types/tidy-category";

export function TidyCategoriesManager({
  categories,
  onChange,
  onHistoryRefresh,
}: {
  categories: TidyCategory[];
  onChange: (categories: TidyCategory[]) => void;
  onHistoryRefresh: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TidyCategory | null>(null);
  const [creating, setCreating] = useState(false);
  const [label, setLabel] = useState("");
  const [iconKey, setIconKey] = useState("sparkles");
  const [colorToken, setColorToken] = useState<TidyCategoryColor>("purple");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function startEdit(category: TidyCategory) {
    setEditing(category);
    setCreating(false);
    setLabel(category.label);
    setIconKey(category.icon_key);
    setColorToken(category.color_token);
    setError(null);
  }

  function startCreate() {
    setEditing(null);
    setCreating(true);
    setLabel("");
    setIconKey("sparkles");
    setColorToken("purple");
    setError(null);
  }

  async function save() {
    if (!label.trim()) {
      setError("Enter a category label.");
      return;
    }
    setSaving(true);
    setError(null);
    const client = createBrowserClientInstance();
    const nextCategory: TidyCategory = {
      id: editing?.id ?? "",
      user_id: editing?.user_id ?? "",
      label: label.trim(),
      icon_key: iconKey,
      color_token: colorToken,
      sort_order: editing?.sort_order ?? categories.length,
    };
    const result = editing
      ? await editTidyCategory(client, nextCategory)
      : await createTidyCategory(client, nextCategory);
    setSaving(false);
    if (result.error || !result.data) {
      setError(formatSupabaseError(result.error) || "Could not save category.");
      return;
    }
    onChange(
      editing
        ? categories.map((category) => category.id === result.data!.id ? result.data! : category)
        : [...categories, result.data!],
    );
    if (editing) onHistoryRefresh();
    setEditing(null);
    setCreating(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
      >
        <Pencil className="size-3.5" /> Manage Icons / Categories
      </button>
      {open ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6">
          <button type="button" className="absolute inset-0 bg-zinc-950/30" onClick={() => setOpen(false)} aria-label="Close category manager" />
          <div role="dialog" aria-modal="true" aria-labelledby="tidy-category-title" className="relative z-10 flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
            <header className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
              <div>
                <h2 id="tidy-category-title" className="text-sm font-semibold text-zinc-900">Manage Icons / Categories</h2>
                <p className="mt-1 text-xs text-zinc-500">Edits update the icon and category on past point logs too.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100" aria-label="Close"><X className="size-4" /></button>
            </header>
            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {categories.map((category) => (
                <button key={category.id} type="button" onClick={() => startEdit(category)} className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left ${editing?.id === category.id ? "border-zinc-900 bg-zinc-50" : "border-zinc-200 hover:bg-zinc-50"}`}>
                  <span className="flex min-w-0 items-center gap-2">
                    <TidyIconBadge iconKey={category.icon_key} colorToken={category.color_token} size="sm" />
                    <span className="truncate text-sm font-medium text-zinc-800">{category.label}</span>
                  </span>
                  <Pencil className="size-3.5 shrink-0 text-zinc-400" />
                </button>
              ))}
              <button type="button" onClick={startCreate} className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-300 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
                <Plus className="size-4" /> New Icon Category
              </button>
            </div>
            {editing || creating ? (
              <div className="space-y-3 border-t border-zinc-100 p-4">
                <input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Category label" className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm" />
                <TidyIconPicker iconKey={iconKey} colorToken={colorToken} onChange={(selection) => { setIconKey(selection.icon_key); setColorToken(selection.color_token); }} />
                {error ? <p role="alert" className="text-xs text-red-700">{error}</p> : null}
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => { setEditing(null); setCreating(false); }} className="rounded-lg border border-zinc-200 px-3 py-2 text-sm">Cancel</button>
                  <button type="button" disabled={saving} onClick={() => void save()} className="rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">{saving ? "Saving…" : creating ? "Create category" : "Save category"}</button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
