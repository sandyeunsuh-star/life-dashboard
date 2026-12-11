"use client";

import type { ReactNode } from "react";
import { GitMerge, Plus, Settings2, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";

import {
  TidyIconBadge,
  TidyIconPicker,
} from "@/app/tidy-guild/tidy-icon-picker";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  createTidyCategory,
  mergeTidyCategoryInto,
  updateTidyCategory,
} from "@/lib/supabase/queries/tidy-categories";
import {
  TIDY_CATEGORY_COLORS,
  type TidyCategory,
  type TidyCategoryColor,
} from "@/lib/supabase/types/tidy-category";

type RowDraft = {
  label: string;
  iconKey: string;
  colorToken: TidyCategoryColor;
};

export function TidyCategoriesManager({
  categories,
  onChange,
  onHistoryRefresh,
  variant = "toolbar",
}: {
  categories: TidyCategory[];
  onChange: (categories: TidyCategory[]) => void;
  onHistoryRefresh: () => void;
  variant?: "toolbar" | "compact" | "menu";
}) {
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createDraft, setCreateDraft] = useState<RowDraft>({
    label: "",
    iconKey: "sparkles",
    colorToken: "purple",
  });
  const [mergeSourceId, setMergeSourceId] = useState<string | null>(null);
  const [mergeTargetId, setMergeTargetId] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const duplicateLabelGroups = useMemo(() => {
    const groups = new Map<string, TidyCategory[]>();
    for (const category of categories) {
      const key = category.label.trim().toLowerCase();
      if (!key) continue;
      const list = groups.get(key) ?? [];
      list.push(category);
      groups.set(key, list);
    }
    return [...groups.values()].filter((group) => group.length > 1);
  }, [categories]);

  function draftFor(category: TidyCategory): RowDraft {
    return (
      drafts[category.id] ?? {
        label: category.label,
        iconKey: category.icon_key,
        colorToken: category.color_token,
      }
    );
  }

  function updateDraft(categoryId: string, next: RowDraft) {
    setDrafts((current) => ({ ...current, [categoryId]: next }));
  }

  async function saveRow(category: TidyCategory) {
    const draft = draftFor(category);
    if (!draft.label.trim()) {
      setError("Enter a category label.");
      return;
    }
    setRowBusyId(category.id);
    setError(null);
    const client = createBrowserClientInstance();
    const result = await updateTidyCategory(client, {
      ...category,
      label: draft.label.trim(),
      icon_key: draft.iconKey,
      color_token: draft.colorToken,
    });
    setRowBusyId(null);
    if (result.error || !result.data) {
      setError(formatSupabaseError(result.error) || "Could not save category.");
      return;
    }
    onChange(
      categories.map((entry) =>
        entry.id === result.data!.id ? result.data! : entry,
      ),
    );
    setDrafts((current) => {
      const next = { ...current };
      delete next[category.id];
      return next;
    });
    onHistoryRefresh();
  }

  async function createCategory() {
    if (!createDraft.label.trim()) {
      setError("Enter a category label.");
      return;
    }
    setRowBusyId("__create__");
    setError(null);
    const client = createBrowserClientInstance();
    const result = await createTidyCategory(client, {
      label: createDraft.label.trim(),
      icon_key: createDraft.iconKey,
      color_token: createDraft.colorToken,
    });
    setRowBusyId(null);
    if (result.error || !result.data) {
      setError(formatSupabaseError(result.error) || "Could not create category.");
      return;
    }
    onChange(
      [...categories, result.data!].sort(
        (a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label),
      ),
    );
    setCreating(false);
    setCreateDraft({ label: "", iconKey: "sparkles", colorToken: "purple" });
  }

  async function confirmMerge() {
    if (!mergeSourceId || !mergeTargetId) return;
    setRowBusyId(mergeSourceId);
    setError(null);
    const client = createBrowserClientInstance();
    const result = await mergeTidyCategoryInto(
      client,
      mergeSourceId,
      mergeTargetId,
    );
    setRowBusyId(null);
    if (result.error || !result.data) {
      setError(formatSupabaseError(result.error) || "Could not merge categories.");
      return;
    }
    onChange(categories.filter((entry) => entry.id !== mergeSourceId));
    setMergeSourceId(null);
    setMergeTargetId("");
    onHistoryRefresh();
  }

  async function cleanExactDuplicates() {
    if (!duplicateLabelGroups.length) return;
    setBulkBusy(true);
    setError(null);
    const client = createBrowserClientInstance();
    try {
      let nextCategories = [...categories];
      for (const group of duplicateLabelGroups) {
        const sorted = [...group].sort(
          (a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label),
        );
        const keeper = sorted[0]!;
        for (const duplicate of sorted.slice(1)) {
          const result = await mergeTidyCategoryInto(
            client,
            duplicate.id,
            keeper.id,
          );
          if (result.error) throw result.error;
          nextCategories = nextCategories.filter(
            (entry) => entry.id !== duplicate.id,
          );
        }
      }
      onChange(nextCategories);
      onHistoryRefresh();
    } catch (mergeError) {
      setError(formatSupabaseError(mergeError));
    } finally {
      setBulkBusy(false);
    }
  }

  const triggerClass =
    variant === "menu"
      ? "inline-flex h-9 w-full min-w-0 items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
      : variant === "compact"
        ? "inline-flex h-9 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
        : "inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={triggerClass}
      >
        <Settings2 className="size-3.5" aria-hidden />
        {variant === "toolbar" ? "Manage Icon Categories" : "Manage"}
      </button>
      {open ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6">
          <button
            type="button"
            className="absolute inset-0 bg-zinc-950/30"
            onClick={() => setOpen(false)}
            aria-label="Close category manager"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tidy-category-title"
            className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
              <div>
                <h2 id="tidy-category-title" className="text-sm font-semibold text-zinc-900">
                  Manage Icon Categories
                </h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Rename icons, merge duplicates, and keep past point logs aligned.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </header>

            <div className="flex flex-wrap items-center gap-2 border-b border-zinc-100 px-4 py-3">
              {duplicateLabelGroups.length ? (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void cleanExactDuplicates()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                >
                  <GitMerge className="size-3.5" aria-hidden />
                  Clean up exact duplicates ({duplicateLabelGroups.length})
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setCreating((value) => !value)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                <Plus className="size-3.5" aria-hidden />
                New category
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {creating ? (
                <CategoryRow
                  draft={createDraft}
                  onDraftChange={setCreateDraft}
                  onSave={() => void createCategory()}
                  saving={rowBusyId === "__create__"}
                  saveLabel="Create"
                />
              ) : null}

              {categories.map((category) => {
                const draft = draftFor(category);
                const dirty =
                  draft.label !== category.label ||
                  draft.iconKey !== category.icon_key ||
                  draft.colorToken !== category.color_token;
                const mergeTargets = categories.filter(
                  (entry) => entry.id !== category.id,
                );
                return (
                  <CategoryRow
                    key={category.id}
                    draft={draft}
                    onDraftChange={(next) => updateDraft(category.id, next)}
                    onSave={() => void saveRow(category)}
                    saving={rowBusyId === category.id}
                    dirty={dirty}
                    footer={
                      mergeTargets.length ? (
                        <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              setMergeSourceId(category.id);
                              setMergeTargetId(mergeTargets[0]?.id ?? "");
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-600 hover:text-zinc-900"
                          >
                            <GitMerge className="size-3" aria-hidden />
                            Merge / delete
                          </button>
                        </div>
                      ) : (
                        <p className="border-t border-zinc-100 pt-2 text-[11px] text-zinc-500">
                          Add another category to enable merge / delete.
                        </p>
                      )
                    }
                  />
                );
              })}
            </div>

            {mergeSourceId ? (
              <div className="border-t border-zinc-100 bg-zinc-50 p-4">
                <p className="text-xs font-medium text-zinc-800">
                  Merge into another category, then delete this duplicate.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <select
                    value={mergeTargetId}
                    onChange={(event) => setMergeTargetId(event.target.value)}
                    className="h-9 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-2 text-sm"
                  >
                    {categories
                      .filter((entry) => entry.id !== mergeSourceId)
                      .map((entry) => (
                        <option key={entry.id} value={entry.id}>
                          {entry.label}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!mergeTargetId || rowBusyId !== null}
                    onClick={() => void confirmMerge()}
                    className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white disabled:opacity-50"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                    Merge & remove
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMergeSourceId(null);
                      setMergeTargetId("");
                    }}
                    className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}

            {error ? (
              <p role="alert" className="border-t border-zinc-100 px-4 py-3 text-xs text-red-700">
                {error}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

function CategoryRow({
  draft,
  onDraftChange,
  onSave,
  saving,
  dirty = true,
  saveLabel = "Save",
  footer,
}: {
  draft: RowDraft;
  onDraftChange: (draft: RowDraft) => void;
  onSave: () => void;
  saving: boolean;
  dirty?: boolean;
  saveLabel?: string;
  footer?: ReactNode;
}) {
  const [iconOpen, setIconOpen] = useState(false);

  return (
    <div className="space-y-2 rounded-xl border border-zinc-200 p-3">
      <div className="flex flex-wrap items-start gap-2">
        <button
          type="button"
          onClick={() => setIconOpen(true)}
          className="shrink-0 rounded-lg border border-zinc-200 p-1 hover:bg-zinc-50"
          aria-label="Pick icon"
        >
          <TidyIconBadge
            iconKey={draft.iconKey}
            colorToken={draft.colorToken}
            size="sm"
          />
        </button>
        <input
          value={draft.label}
          onChange={(event) =>
            onDraftChange({ ...draft, label: event.target.value })
          }
          placeholder="Category label"
          className="h-9 min-w-[10rem] flex-1 rounded-lg border border-zinc-200 px-3 text-sm"
        />
        <div className="flex flex-wrap gap-1">
          {TIDY_CATEGORY_COLORS.map((swatch) => (
            <button
              key={swatch.token}
              type="button"
              title={swatch.label}
              onClick={() => onDraftChange({ ...draft, colorToken: swatch.token })}
              className={`size-6 rounded-full border ${
                draft.colorToken === swatch.token
                  ? "ring-2 ring-zinc-900 ring-offset-1"
                  : "border-zinc-200"
              } ${swatch.className.split(" ")[0]}`}
            />
          ))}
        </div>
        <button
          type="button"
          disabled={
            saving || (saveLabel === "Create" ? !draft.label.trim() : !dirty)
          }
          onClick={onSave}
          className="rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white disabled:opacity-40"
        >
          {saving ? "Saving…" : saveLabel}
        </button>
      </div>
      {footer}
      {iconOpen ? (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-3">
          <button
            type="button"
            className="absolute inset-0 bg-zinc-950/30"
            onClick={() => setIconOpen(false)}
            aria-label="Close icon picker"
          />
          <div className="relative z-10 w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl">
            <TidyIconPicker
              iconKey={draft.iconKey}
              colorToken={draft.colorToken}
              onChange={(selection) =>
                onDraftChange({
                  ...draft,
                  iconKey: selection.icon_key,
                  colorToken: selection.color_token,
                })
              }
            />
            <button
              type="button"
              onClick={() => setIconOpen(false)}
              className="mt-3 w-full rounded-lg border border-zinc-200 py-2 text-sm font-medium text-zinc-700"
            >
              Done
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}