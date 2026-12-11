"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";

import { TidyIconBadge, TidyIconPicker } from "@/app/tidy-guild/tidy-icon-picker";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { TidyCategoriesManager } from "@/app/tidy-guild/tidy-categories-manager";
import { createTidyCategory } from "@/lib/supabase/queries/tidy-categories";
import type { TidyCategory, TidyCategoryColor } from "@/lib/supabase/types/tidy-category";

export function TidyCategorySelector({
  categories,
  value,
  onChange,
  onCategoriesChange,
  onCategoriesRefresh,
  layout = "inline",
}: {
  categories: TidyCategory[];
  value: string;
  onChange: (categoryId: string, category?: TidyCategory) => void;
  onCategoriesChange: (categories: TidyCategory[]) => void;
  onCategoriesRefresh?: () => void;
  layout?: "inline" | "menu";
}) {
  const [creating, setCreating] = useState(false);
  const [label, setLabel] = useState("");
  const [iconKey, setIconKey] = useState("sparkles");
  const [colorToken, setColorToken] = useState<TidyCategoryColor>("purple");
  const [error, setError] = useState<string | null>(null);
  const selected = categories.find((category) => category.id === value);

  async function saveCategory() {
    if (!label.trim()) {
      setError("Enter a category label.");
      return;
    }
    const { data, error: saveError } = await createTidyCategory(
      createBrowserClientInstance(),
      { label, icon_key: iconKey, color_token: colorToken },
    );
    if (saveError || !data) {
      setError(formatSupabaseError(saveError));
      return;
    }
    onCategoriesChange([...categories, data].sort((a, b) => a.sort_order - b.sort_order));
    onChange(data.id, data);
    setCreating(false);
    setLabel("");
    setError(null);
  }

  const rootClass =
    layout === "menu"
      ? "flex w-full min-w-0 flex-col gap-2"
      : "flex flex-wrap items-center gap-2";

  const selectRowClass =
    layout === "menu"
      ? "flex w-full min-w-0 items-center gap-2"
      : "contents";

  const actionsClass =
    layout === "menu"
      ? "flex w-full min-w-0 flex-col gap-1.5"
      : "contents";

  const addButtonClass =
    layout === "menu"
      ? "inline-flex h-9 w-full min-w-0 items-center justify-center gap-1 rounded-lg border border-dashed border-zinc-300 px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
      : "inline-flex h-9 items-center gap-1 rounded-lg border border-dashed border-zinc-300 px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50";

  return (
    <div className={rootClass}>
      <div className={selectRowClass}>
        {selected ? (
          <TidyIconBadge
            iconKey={selected.icon_key}
            colorToken={selected.color_token}
            size="sm"
          />
        ) : null}
        <select
          value={value}
          onChange={(event) => {
            const category = categories.find(
              (entry) => entry.id === event.target.value,
            );
            if (category) onChange(category.id, category);
          }}
          className="h-9 min-w-0 flex-1 truncate rounded-lg border border-zinc-200 bg-white px-2 text-sm text-zinc-800"
          aria-label="Icon category"
        >
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </select>
      </div>
      <div className={actionsClass}>
        <TidyCategoriesManager
          variant={layout === "menu" ? "menu" : "compact"}
          categories={categories}
          onChange={onCategoriesChange}
          onHistoryRefresh={() => onCategoriesRefresh?.()}
        />
        <button type="button" onClick={() => setCreating(true)} className={addButtonClass}>
          <Plus className="size-3.5 shrink-0" /> Add new icon
        </button>
      </div>
      {creating ? (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-3">
          <button type="button" className="absolute inset-0 bg-zinc-950/30" onClick={() => setCreating(false)} aria-label="Close new category" />
          <div role="dialog" aria-modal="true" className="relative z-10 w-full max-w-sm space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900">New icon category</h3>
              <button type="button" onClick={() => setCreating(false)} className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100" aria-label="Close"><X className="size-4" /></button>
            </div>
            <input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Category label" className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm" autoFocus />
            <TidyIconPicker iconKey={iconKey} colorToken={colorToken} onChange={(selection) => { setIconKey(selection.icon_key); setColorToken(selection.color_token); }} />
            {error ? <p role="alert" className="text-xs text-red-700">{error}</p> : null}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreating(false)} className="rounded-lg border border-zinc-200 px-3 py-2 text-sm">Cancel</button>
              <button type="button" onClick={() => void saveCategory()} className="rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white">Create category</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
