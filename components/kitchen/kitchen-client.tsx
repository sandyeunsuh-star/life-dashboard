"use client";

import {
  Check,
  ChevronDown,
  Dices,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { pantryMatchKeywords, parsePaprikaRecipesFile } from "@/lib/kitchen/paprika-parse";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  addKitchenPantryItem,
  addKitchenPantryItemsBatch,
  addManualKitchenRecipe,
  bulkUpdateRecipeCategories,
  deleteKitchenPantryItem,
  deleteKitchenRecipe,
  toggleKitchenPantryUsedUp,
  toggleKitchenRecipeCooked,
  updateKitchenRecipeCategories,
  upsertKitchenRecipesFromSync,
} from "@/lib/supabase/queries/kitchen";
import type {
  KitchenPantryItem,
  KitchenPantryLocation,
  KitchenRecipe,
  KitchenSnapshot,
} from "@/lib/supabase/types/kitchen";
import { revalidateAfterTidyPoints } from "@/lib/tidy/revalidate-after-points";

const LOCATIONS: KitchenPantryLocation[] = [
  "Pantry",
  "Fridge",
  "Freezer",
  "Spice Rack",
];

function locationBadgeClass(location: KitchenPantryLocation) {
  if (location === "Fridge") return "border-sky-200 bg-sky-50 text-sky-800";
  if (location === "Freezer") return "border-indigo-200 bg-indigo-50 text-indigo-800";
  if (location === "Spice Rack") return "border-amber-200 bg-amber-50 text-amber-800";
  return "border-stone-200 bg-stone-100 text-stone-700";
}

function formatSyncedAt(iso: string | null) {
  if (!iso) return "Never synced";
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** API errors may arrive as strings or `{ code, message }` — never pass objects to React children. */
function coerceApiMessage(value: unknown, fallback: string): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const message = (value as { message?: unknown }).message;
    if (typeof message === "string") {
      const code = (value as { code?: unknown }).code;
      if (typeof code === "string" || typeof code === "number") {
        return `${message} (${code})`;
      }
      return message;
    }
  }
  if (value !== undefined && value !== null) {
    try {
      return JSON.stringify(value);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function paprikaDeepLink(recipe: KitchenRecipe) {
  if (recipe.paprika_uid) return `paprika3://recipe/${recipe.paprika_uid}`;
  return recipe.source_url;
}

const RECIPE_CUSTOM_CATEGORIES_KEY = "life-dashboard.kitchen.recipe-custom-categories";
const PAPRIKA_TO_TRY_CATEGORY = "To Try";

type RecipeBookFilterId = "all" | "to_try" | "pantry_match" | (string & {});

function loadStoredCustomCategories(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECIPE_CUSTOM_CATEGORIES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string")
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function recipeHasCategory(recipe: KitchenRecipe, category: string) {
  const needle = category.trim().toLowerCase();
  return recipe.categories.some((c) => c.toLowerCase() === needle);
}

function dedupeCategoryNames(names: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of names) {
    const trimmed = name.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

type RecipeDetailModalProps = {
  recipe: KitchenRecipe;
  assignableCategories: string[];
  pantryNames: string[];
  onClose: () => void;
  onToggleCategory: (recipe: KitchenRecipe, category: string, assigned: boolean) => void;
  onMarkCooked: (recipe: KitchenRecipe) => void;
  onUndoCooked: (recipe: KitchenRecipe) => void;
  onDelete: (recipe: KitchenRecipe) => void;
};

function RecipeDetailModal({
  recipe,
  assignableCategories,
  pantryNames,
  onClose,
  onToggleCategory,
  onMarkCooked,
  onUndoCooked,
  onDelete,
}: RecipeDetailModalProps) {
  const deepLink = paprikaDeepLink(recipe);
  const pantryHits = pantryMatchKeywords(pantryNames, recipe.ingredients_text);
  const times =
    [recipe.prep_time, recipe.cook_time].filter(Boolean).join(" · ") || "Times not set";

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-zinc-900/35 p-0 sm:items-center sm:p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-stone-200 bg-white shadow-xl sm:rounded-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="recipe-detail-title"
      >
        <div className="relative h-48 shrink-0 bg-gradient-to-br from-stone-100 to-amber-50 sm:h-56">
          {recipe.photo_url ? (
            <Image
              src={recipe.photo_url}
              alt=""
              fill
              className="object-cover"
              sizes="(max-width: 768px) 100vw, 672px"
              unoptimized
            />
          ) : (
            <div className="flex h-full items-center justify-center font-mono text-[10px] uppercase tracking-[0.2em] text-stone-400">
              Recipe
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 inline-flex size-9 items-center justify-center rounded-full border border-white/80 bg-white/90 text-zinc-800 shadow-sm hover:bg-white"
            aria-label="Close recipe"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
          <h2 id="recipe-detail-title" className="text-xl font-semibold text-zinc-900">
            {recipe.title}
          </h2>
          <p className="mt-1 text-sm text-zinc-500">{times}</p>

          {pantryHits.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {pantryHits.map((name) => (
                <span
                  key={name}
                  className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-800"
                >
                  Pantry: {name}
                </span>
              ))}
            </div>
          ) : null}

          <div className="mt-5">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-500">
              Categories
            </p>
            <div className="flex flex-wrap gap-2">
              {assignableCategories.length === 0 ? (
                <p className="text-sm text-zinc-500">No categories yet — add one from the filter bar.</p>
              ) : (
                assignableCategories.map((category) => {
                  const active = recipeHasCategory(recipe, category);
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => onToggleCategory(recipe, category, !active)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                        active
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300"
                      }`}
                    >
                      {category}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <RecipeDetailSection title="Ingredients">
              <pre className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-700">
                {recipe.ingredients_text?.trim() || "No ingredients listed."}
              </pre>
            </RecipeDetailSection>
            <RecipeDetailSection title="Directions">
              <pre className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-700">
                {recipe.directions_text?.trim() || "No directions listed."}
              </pre>
            </RecipeDetailSection>
          </div>

          <div className="mt-6 flex flex-wrap gap-2 border-t border-stone-100 pt-5">
            {recipe.is_cooked ? (
              <button
                type="button"
                onClick={() => onUndoCooked(recipe)}
                className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Undo cooked
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onMarkCooked(recipe)}
                className="rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800"
              >
                Cooked! (+{recipe.reward_points} pts)
              </button>
            )}
            {deepLink ? (
              <a
                href={deepLink}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                <ExternalLink className="size-3.5" /> Paprika
              </a>
            ) : null}
            <button
              type="button"
              onClick={() => onDelete(recipe)}
              className="rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-600 hover:bg-zinc-50"
            >
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function RecipeDetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-500">
        {title}
      </h3>
      <div className="max-h-56 overflow-y-auto rounded-xl bg-[#F7F5F2] p-3">{children}</div>
    </div>
  );
}

export function KitchenClient({ initial }: { initial: KitchenSnapshot }) {
  const supabase = createBrowserClientInstance();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [pantryItems, setPantryItems] = useState(initial.pantryItems);
  const [recipes, setRecipes] = useState(initial.recipes);
  const [lastSyncedAt, setLastSyncedAt] = useState(initial.lastSyncedAt);
  const [toast, setToast] = useState<string | null>(null);

  const [itemName, setItemName] = useState("");
  const [itemNote, setItemNote] = useState("");
  const [itemLocation, setItemLocation] = useState<KitchenPantryLocation>("Pantry");
  const [batchMode, setBatchMode] = useState(false);
  const [batchText, setBatchText] = useState("");
  const [usedArchiveOpen, setUsedArchiveOpen] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [rouletteId, setRouletteId] = useState<string | null>(null);
  const [detailRecipeId, setDetailRecipeId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const [recipeSearch, setRecipeSearch] = useState("");
  const [recipeCategoryFilter, setRecipeCategoryFilter] =
    useState<RecipeBookFilterId>("all");
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [recipeSelectMode, setRecipeSelectMode] = useState(false);
  const [selectedRecipeIds, setSelectedRecipeIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [bulkCategoryValue, setBulkCategoryValue] = useState("");
  const [bulkCategoryBusy, setBulkCategoryBusy] = useState(false);

  const [rotateIndex, setRotateIndex] = useState(0);

  useEffect(() => {
    setCustomCategories(loadStoredCustomCategories());
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(
      RECIPE_CUSTOM_CATEGORIES_KEY,
      JSON.stringify(customCategories),
    );
  }, [customCategories]);

  const activePantry = useMemo(
    () => pantryItems.filter((item) => !item.is_used_up),
    [pantryItems],
  );
  const usedPantry = useMemo(
    () =>
      pantryItems
        .filter((item) => item.is_used_up)
        .sort((a, b) => Date.parse(b.used_up_at ?? b.updated_at) - Date.parse(a.used_up_at ?? a.updated_at)),
    [pantryItems],
  );
  const bookRecipes = useMemo(
    () => recipes.filter((recipe) => !recipe.is_cooked),
    [recipes],
  );
  const activePantryNames = useMemo(
    () => activePantry.map((item) => item.name),
    [activePantry],
  );

  const recipeFilterPills = useMemo(() => {
    const fromRecipes: string[] = [];
    for (const recipe of recipes) {
      for (const category of recipe.categories) fromRecipes.push(category);
    }
    return dedupeCategoryNames([...customCategories, ...fromRecipes]);
  }, [customCategories, recipes]);

  const assignableCategories = recipeFilterPills;

  const visibleBookRecipes = useMemo(() => {
    const query = recipeSearch.trim().toLowerCase();
    return bookRecipes.filter((recipe) => {
      if (query) {
        const haystack = `${recipe.title} ${recipe.ingredients_text ?? ""} ${recipe.directions_text ?? ""} ${recipe.categories.join(" ")}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      if (recipeCategoryFilter === "all") return true;
      if (recipeCategoryFilter === "to_try") {
        return (
          recipe.categories.length === 0 ||
          recipeHasCategory(recipe, PAPRIKA_TO_TRY_CATEGORY)
        );
      }
      if (recipeCategoryFilter === "pantry_match") {
        return (
          pantryMatchKeywords(activePantryNames, recipe.ingredients_text).length >
          0
        );
      }
      return recipeHasCategory(recipe, recipeCategoryFilter);
    });
  }, [activePantryNames, bookRecipes, recipeCategoryFilter, recipeSearch]);

  const detailRecipe = useMemo(
    () => recipes.find((recipe) => recipe.id === detailRecipeId) ?? null,
    [detailRecipeId, recipes],
  );

  const allVisibleSelected =
    visibleBookRecipes.length > 0 &&
    visibleBookRecipes.every((recipe) => selectedRecipeIds.has(recipe.id));

  useEffect(() => {
    if (activePantry.length < 2) return;
    const id = window.setInterval(() => {
      setRotateIndex((current) => (current + 1) % activePantry.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, [activePantry.length]);

  const spotlightItem = activePantry[rotateIndex % Math.max(activePantry.length, 1)];

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 4200);
  }

  async function handleAddPantry() {
    if (batchMode) {
      const names = batchText.split(",").map((s) => s.trim()).filter(Boolean);
      if (names.length === 0) {
        showToast("Enter comma-separated item names");
        return;
      }
      const { data, error } = await addKitchenPantryItemsBatch(
        supabase,
        names,
        itemLocation,
      );
      if (error) {
        showToast(formatSupabaseError(error));
        return;
      }
      setPantryItems((current) => [...current, ...data]);
      setBatchText("");
      showToast(`Added ${data.length} pantry item${data.length === 1 ? "" : "s"}`);
      return;
    }

    const { data, error } = await addKitchenPantryItem(supabase, {
      name: itemName,
      note: itemNote,
      location: itemLocation,
    });
    if (error || !data) {
      showToast(formatSupabaseError(error));
      return;
    }
    setPantryItems((current) => [...current, data]);
    setItemName("");
    setItemNote("");
  }

  async function markUsedUp(item: KitchenPantryItem) {
    const { data, awarded, error } = await toggleKitchenPantryUsedUp(
      supabase,
      item.id,
      true,
    );
    if (error || !data) {
      showToast(formatSupabaseError(error));
      return;
    }
    setPantryItems((current) => current.map((row) => (row.id === data.id ? data : row)));
    if (awarded > 0) {
      showToast(`Used up! +${awarded} Tidy Guild pts`);
      void revalidateAfterTidyPoints();
    }
  }

  async function undoUsedUp(item: KitchenPantryItem) {
    const { data, error } = await toggleKitchenPantryUsedUp(supabase, item.id, false);
    if (error || !data) {
      showToast(formatSupabaseError(error));
      return;
    }
    setPantryItems((current) => current.map((row) => (row.id === data.id ? data : row)));
    void revalidateAfterTidyPoints();
  }

  async function removePantry(item: KitchenPantryItem) {
    const { error } = await deleteKitchenPantryItem(supabase, item.id);
    if (error) {
      showToast(formatSupabaseError(error));
      return;
    }
    setPantryItems((current) => current.filter((row) => row.id !== item.id));
  }

  function formatPaprikaSyncStatus(body: {
    syncedCount?: number;
    matchedCategoryName?: string;
    totalRecipesInAccount?: number;
    recipe_count?: number;
    spotlight_category?: string;
    sampleCategories?: unknown[];
  }): string {
    const syncedCount = body.syncedCount ?? body.recipe_count ?? 0;
    const category =
      body.matchedCategoryName ?? body.spotlight_category ?? "To Try";
    const total = body.totalRecipesInAccount;

    if (syncedCount > 0) {
      return `Synced ${syncedCount} recipe${syncedCount === 1 ? "" : "s"} from '${category}'`;
    }
    const totalHint =
      typeof total === "number"
        ? ` (${total} total in Paprika)`
        : "";
    const sampleHint =
      body.sampleCategories && body.sampleCategories.length > 0
        ? ` sampleCategories=${JSON.stringify(body.sampleCategories)}.`
        : "";
    return `Found 0 recipes in '${category}'${totalHint}.${sampleHint} Check that recipes are categorized under '${category}' in Paprika.`;
  }

  type PaprikaSyncResponse = {
    error?: unknown;
    synced_at?: string;
    recipes?: KitchenRecipe[];
    syncedCount?: number;
    checkedCount?: number;
    remainingUnchecked?: number;
    matchedCategoryName?: string;
    availableCategories?: string[];
    totalRecipesInAccount?: number;
    recipe_count?: number;
    spotlight_category?: string;
    sampleCategories?: unknown[];
  };

  function mergePaprikaRecipes(incoming: KitchenRecipe[]) {
    if (incoming.length === 0) return;
    setRecipes((current) => {
      const byUid = new Map(
        current.filter((r) => r.paprika_uid).map((r) => [r.paprika_uid!, r]),
      );
      for (const recipe of incoming) {
        if (!recipe.is_spotlight) {
          byUid.delete(recipe.paprika_uid!);
          continue;
        }
        byUid.set(recipe.paprika_uid!, recipe);
      }
      const manual = current.filter((r) => !r.paprika_uid);
      return [...manual, ...byUid.values()].sort(
        (a, b) =>
          Date.parse(b.synced_at ?? b.created_at) -
          Date.parse(a.synced_at ?? a.created_at),
      );
    });
  }

  async function fetchPaprikaSyncChunk(
    signal: AbortSignal,
  ): Promise<PaprikaSyncResponse> {
    const res = await fetch("/api/paprika/sync", {
      method: "POST",
      signal,
    });
    const body = (await res.json()) as PaprikaSyncResponse;
    if (!res.ok) {
      throw new Error(coerceApiMessage(body.error, "Paprika sync failed"));
    }
    return body;
  }

  async function syncPaprika() {
    setSyncing(true);
    setSyncStatus("Checking recipes…");
    const CHUNK_TIMEOUT_MS = 45_000;
    let totalToCheck: number | null = null;
    let totalChecked = 0;
    let lastBody: PaprikaSyncResponse | null = null;
    let aggregatedSynced = 0;

    try {
      for (;;) {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(
          () => controller.abort(),
          CHUNK_TIMEOUT_MS,
        );
        let body: PaprikaSyncResponse;
        try {
          body = await fetchPaprikaSyncChunk(controller.signal);
        } finally {
          window.clearTimeout(timeoutId);
        }

        lastBody = body;
        if (body.synced_at) setLastSyncedAt(body.synced_at);
        aggregatedSynced += body.syncedCount ?? body.recipe_count ?? 0;
        if (body.recipes?.length) mergePaprikaRecipes(body.recipes);

        const checkedThisChunk = body.checkedCount ?? 0;
        if (totalToCheck == null && checkedThisChunk > 0) {
          totalToCheck =
            checkedThisChunk + (body.remainingUnchecked ?? 0);
        }
        totalChecked += checkedThisChunk;

        const remaining = body.remainingUnchecked ?? 0;
        if (remaining > 0) {
          const total =
            totalToCheck ?? totalChecked + remaining;
          setSyncStatus(
            `Checking recipes… (${Math.min(totalChecked, total)}/${total})`,
          );
          continue;
        }

        break;
      }

      const finalBody: PaprikaSyncResponse = {
        ...lastBody,
        syncedCount: aggregatedSynced,
        recipe_count: aggregatedSynced,
      };
      const statusMessage = formatPaprikaSyncStatus(finalBody);
      setSyncStatus(statusMessage);
      showToast(statusMessage);
    } catch (err) {
      const message =
        err instanceof DOMException && err.name === "AbortError"
          ? "Paprika sync timed out — try again or import a .paprikarecipes backup"
          : err instanceof Error && err.message
            ? err.message
            : "Paprika sync failed — check network";
      setSyncStatus(message);
      showToast(message);
    } finally {
      setSyncing(false);
    }
  }

  async function importPaprikaFile(file: File) {
    setImporting(true);
    try {
      const parsed = await parsePaprikaRecipesFile(file);
      if (parsed.length === 0) {
        showToast("No recipes found in that export");
        return;
      }
      const syncedAt = new Date().toISOString();
      const { data, error } = await upsertKitchenRecipesFromSync(
        supabase,
        parsed,
        syncedAt,
      );
      if (error) {
        showToast(formatSupabaseError(error));
        return;
      }
      setLastSyncedAt(syncedAt);
      setRecipes((current) => {
        const map = new Map(current.map((r) => [r.id, r]));
        for (const row of data) map.set(row.id, row);
        return [...map.values()];
      });
      showToast(`Imported ${data.length} recipe${data.length === 1 ? "" : "s"}`);
    } catch {
      showToast("Could not read .paprikarecipes file");
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function pinRecipe() {
    const title = window.prompt("Recipe title to pin?");
    if (!title?.trim()) return;
    const ingredients = window.prompt("Ingredients (optional)") ?? "";
    const { data, error } = await addManualKitchenRecipe(supabase, {
      title: title.trim(),
      ingredients_text: ingredients.trim() || null,
    });
    if (error || !data) {
      showToast(formatSupabaseError(error));
      return;
    }
    setRecipes((current) => [data, ...current]);
    showToast("Pinned to To Try");
  }

  function pickRoulette() {
    if (visibleBookRecipes.length === 0) {
      showToast("No recipes match your current filter");
      return;
    }
    const pick =
      visibleBookRecipes[Math.floor(Math.random() * visibleBookRecipes.length)];
    setRouletteId(pick.id);
    setDetailRecipeId(pick.id);
    showToast(`Tonight: ${pick.title}`);
  }

  function persistRecipeRow(next: KitchenRecipe) {
    setRecipes((current) =>
      current.map((row) => (row.id === next.id ? next : row)),
    );
  }

  async function setRecipeCategories(recipe: KitchenRecipe, categories: string[]) {
    const { data, error } = await updateKitchenRecipeCategories(
      supabase,
      recipe.id,
      categories,
    );
    if (error || !data) {
      showToast(formatSupabaseError(error));
      return;
    }
    persistRecipeRow(data);
  }

  async function handleToggleRecipeCategory(
    recipe: KitchenRecipe,
    category: string,
    assigned: boolean,
  ) {
    let next = [...recipe.categories];
    if (assigned) {
      if (!recipeHasCategory(recipe, category)) next.push(category.trim());
    } else {
      const lower = category.trim().toLowerCase();
      next = next.filter((c) => c.toLowerCase() !== lower);
    }
    await setRecipeCategories(recipe, next);
  }

  function addCustomCategory(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    setCustomCategories((current) => dedupeCategoryNames([...current, trimmed]));
  }

  function promptNewCategory() {
    const name = window.prompt("New category name?");
    if (!name?.trim()) return;
    addCustomCategory(name.trim());
    showToast(`Added category “${name.trim()}”`);
  }

  function toggleRecipeSelect(recipeId: string) {
    setSelectedRecipeIds((current) => {
      const next = new Set(current);
      if (next.has(recipeId)) next.delete(recipeId);
      else next.add(recipeId);
      return next;
    });
  }

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      setSelectedRecipeIds((current) => {
        const next = new Set(current);
        for (const recipe of visibleBookRecipes) next.delete(recipe.id);
        return next;
      });
      return;
    }
    setSelectedRecipeIds((current) => {
      const next = new Set(current);
      for (const recipe of visibleBookRecipes) next.add(recipe.id);
      return next;
    });
  }

  function exitRecipeSelectMode() {
    setRecipeSelectMode(false);
    setSelectedRecipeIds(new Set());
    setBulkCategoryValue("");
  }

  async function runBulkCategoryAction(action: "add" | "remove") {
    const category = bulkCategoryValue.trim();
    if (!category) {
      showToast("Choose or type a category");
      return;
    }
    if (selectedRecipeIds.size === 0) return;

    setBulkCategoryBusy(true);
    const { data, error } = await bulkUpdateRecipeCategories(
      supabase,
      [...selectedRecipeIds],
      action,
      category,
    );
    setBulkCategoryBusy(false);

    if (error) {
      showToast(formatSupabaseError(error));
      return;
    }

    if (action === "add") addCustomCategory(category);

    setRecipes((current) => {
      const map = new Map(current.map((row) => [row.id, row]));
      for (const row of data) map.set(row.id, row);
      return [...map.values()];
    });

    showToast(
      action === "add"
        ? `Added “${category}” to ${data.length} recipe${data.length === 1 ? "" : "s"}`
        : `Removed “${category}” from ${data.length} recipe${data.length === 1 ? "" : "s"}`,
    );
  }

  function activateRecipeCard(recipe: KitchenRecipe) {
    if (recipeSelectMode) {
      toggleRecipeSelect(recipe.id);
      return;
    }
    setDetailRecipeId(recipe.id);
  }

  async function markCooked(recipe: KitchenRecipe) {
    const { data, awarded, error } = await toggleKitchenRecipeCooked(
      supabase,
      recipe.id,
      true,
    );
    if (error || !data) {
      showToast(formatSupabaseError(error));
      return;
    }
    setRecipes((current) => current.map((row) => (row.id === data.id ? data : row)));
    if (awarded > 0) {
      showToast(`Cooked! +${awarded} Tidy Guild pts`);
      void revalidateAfterTidyPoints();
    }
  }

  async function undoCooked(recipe: KitchenRecipe) {
    const { data, error } = await toggleKitchenRecipeCooked(supabase, recipe.id, false);
    if (error || !data) {
      showToast(formatSupabaseError(error));
      return;
    }
    setRecipes((current) => current.map((row) => (row.id === data.id ? data : row)));
    void revalidateAfterTidyPoints();
  }

  async function removeRecipe(recipe: KitchenRecipe) {
    const { error } = await deleteKitchenRecipe(supabase, recipe.id);
    if (error) {
      showToast(formatSupabaseError(error));
      return;
    }
    setRecipes((current) => current.filter((row) => row.id !== recipe.id));
    if (detailRecipeId === recipe.id) setDetailRecipeId(null);
    setSelectedRecipeIds((current) => {
      if (!current.has(recipe.id)) return current;
      const next = new Set(current);
      next.delete(recipe.id);
      return next;
    });
  }

  const groupedActive = useMemo(() => {
    const groups: Record<KitchenPantryLocation, KitchenPantryItem[]> = {
      Pantry: [],
      Fridge: [],
      Freezer: [],
      "Spice Rack": [],
    };
    for (const item of activePantry) groups[item.location].push(item);
    return groups;
  }, [activePantry]);

  return (
    <main className="min-h-screen bg-[#F7F5F2] px-4 py-8 pb-28 text-zinc-900 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-stone-500">
            Sanctuary &amp; Systems
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-900">
            Kitchen
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600">
            Anti-inventory pantry shelf plus Paprika &ldquo;To Try&rdquo; spotlight — earn Tidy
            Guild points when you cook through what you already have.
          </p>
        </header>

        <section className="mb-10 rounded-2xl border border-stone-200/90 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">Use Me First</h2>
              <p className="text-sm text-zinc-600">Pantry shelf — finish before you buy more</p>
            </div>
            {spotlightItem ? (
              <div
                key={spotlightItem.id}
                className="flex max-w-md items-center gap-2 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-sm text-amber-950 transition-opacity"
              >
                <Sparkles className="size-4 shrink-0 text-amber-600" aria-hidden />
                <span>
                  Rotating pick: <strong>{spotlightItem.name}</strong>
                  {spotlightItem.note ? (
                    <span className="text-amber-800/80"> · {spotlightItem.note}</span>
                  ) : null}
                </span>
              </div>
            ) : null}
          </div>

          <div className="mb-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setBatchMode(false)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
                !batchMode
                  ? "border-zinc-900 bg-zinc-900 text-white"
                  : "border-zinc-200 bg-white text-zinc-700"
              }`}
            >
              Single add
            </button>
            <button
              type="button"
              onClick={() => setBatchMode(true)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
                batchMode
                  ? "border-zinc-900 bg-zinc-900 text-white"
                  : "border-zinc-200 bg-white text-zinc-700"
              }`}
            >
              Batch add
            </button>
          </div>

          {batchMode ? (
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="block flex-1">
                <span className="mb-1 block text-xs font-medium text-zinc-600">
                  Comma-separated items
                </span>
                <input
                  value={batchText}
                  onChange={(e) => setBatchText(e.target.value)}
                  placeholder="red lentils, tahini, gochujang"
                  className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-400"
                />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {LOCATIONS.map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setItemLocation(loc)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${locationBadgeClass(loc)} ${
                      itemLocation === loc ? "ring-2 ring-zinc-900/20" : ""
                    }`}
                  >
                    {loc}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => void handleAddPantry()}
                  className="inline-flex h-10 items-center gap-1 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800"
                >
                  <Plus className="size-4" /> Add
                </button>
              </div>
            </div>
          ) : (
            <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-zinc-600">Item name</span>
                <input
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="Coconut milk"
                  className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-400"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-zinc-600">Note</span>
                <input
                  value={itemNote}
                  onChange={(e) => setItemNote(e.target.value)}
                  placeholder="half bag"
                  className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-400"
                />
              </label>
              <div className="flex flex-wrap gap-1">
                {LOCATIONS.map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setItemLocation(loc)}
                    className={`rounded-full border px-2 py-1 text-[10px] font-medium ${locationBadgeClass(loc)} ${
                      itemLocation === loc ? "ring-2 ring-zinc-900/20" : ""
                    }`}
                  >
                    {loc}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => void handleAddPantry()}
                className="inline-flex h-10 items-center justify-center gap-1 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800"
              >
                <Plus className="size-4" />
                <span className="font-mono text-[10px]">+10</span> Add
              </button>
            </div>
          )}

          {activePantry.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-200 bg-[#F7F5F2] px-4 py-8 text-center text-sm text-zinc-500">
              Shelf is clear — add items you want to use up first.
            </p>
          ) : (
            <div className="space-y-6">
              {LOCATIONS.map((loc) =>
                groupedActive[loc].length > 0 ? (
                  <div key={loc}>
                    <h3 className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.15em] text-zinc-500">
                      {loc}
                    </h3>
                    <ul className="flex flex-wrap gap-2">
                      {groupedActive[loc].map((item) => (
                        <li
                          key={item.id}
                          className="flex max-w-full flex-col gap-2 rounded-xl border border-stone-200 bg-[#F7F5F2] p-3 sm:max-w-xs"
                        >
                          <div>
                            <p className="font-medium text-zinc-900">{item.name}</p>
                            {item.note ? (
                              <p className="text-xs text-zinc-500">{item.note}</p>
                            ) : null}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => void markUsedUp(item)}
                              className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
                            >
                              Used Up (+{item.reward_points} pts)
                            </button>
                            <button
                              type="button"
                              onClick={() => void removePantry(item)}
                              className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs text-zinc-600 hover:bg-white"
                            >
                              Remove
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null,
              )}
            </div>
          )}

          {usedPantry.length > 0 ? (
            <div className="mt-6 border-t border-stone-100 pt-4">
              <button
                type="button"
                onClick={() => setUsedArchiveOpen((open) => !open)}
                className="flex w-full items-center justify-between text-left text-sm font-medium text-zinc-700"
              >
                Recently Used Up ({usedPantry.length})
                <ChevronDown
                  className={`size-4 transition ${usedArchiveOpen ? "rotate-180" : ""}`}
                />
              </button>
              {usedArchiveOpen ? (
                <ul className="mt-3 space-y-2">
                  {usedPantry.slice(0, 12).map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-100 bg-stone-50 px-3 py-2 text-sm"
                    >
                      <span className="text-zinc-600 line-through">{item.name}</span>
                      <button
                        type="button"
                        onClick={() => void undoUsedUp(item)}
                        className="text-xs font-medium text-zinc-700 underline-offset-2 hover:underline"
                      >
                        Undo
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </section>

        <section className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">Recipe Book</h2>
              <p className="text-sm text-zinc-600">
                Your recipe vault · {bookRecipes.length} recipe
                {bookRecipes.length === 1 ? "" : "s"}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">
                Last Paprika sync: {formatSyncedAt(lastSyncedAt)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  if (recipeSelectMode) exitRecipeSelectMode();
                  else setRecipeSelectMode(true);
                }}
                className={`inline-flex h-9 items-center rounded-lg border px-3 text-xs font-medium ${
                  recipeSelectMode
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50"
                }`}
              >
                {recipeSelectMode ? "Cancel Selection" : "Select"}
              </button>
              <button
                type="button"
                disabled={syncing}
                onClick={() => void syncPaprika()}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-60"
              >
                {syncing ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="size-3.5" />
                )}
                Sync Paprika
              </button>
              <button
                type="button"
                onClick={pickRoulette}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
              >
                <Dices className="size-3.5" /> Pick Tonight&apos;s Dinner
              </button>
              <button
                type="button"
                onClick={() => void pinRecipe()}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-900 px-3 text-xs font-medium text-white hover:bg-zinc-800"
              >
                <Plus className="size-3.5" /> Pin Recipe
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-dashed border-zinc-300 px-3 text-xs text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
              >
                {importing ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Upload className="size-3.5" />
                )}
                Import .paprikarecipes
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".paprikarecipes,application/zip"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void importPaprikaFile(file);
                }}
              />
            </div>
          </div>

          <div className="mb-4">
            <label className="relative block">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
                aria-hidden
              />
              <input
                value={recipeSearch}
                onChange={(e) => setRecipeSearch(e.target.value)}
                placeholder="Search recipes…"
                className="h-10 w-full rounded-xl border border-zinc-200 bg-[#F7F5F2] py-2 pl-10 pr-3 text-sm outline-none focus:border-zinc-400 focus:bg-white"
              />
            </label>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all" as const, label: "All" },
                  { id: "to_try" as const, label: "To Try" },
                  { id: "pantry_match" as const, label: "Pantry Match" },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setRecipeCategoryFilter(pill.id)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                    recipeCategoryFilter === pill.id
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
              {recipeFilterPills.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setRecipeCategoryFilter(category)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                    recipeCategoryFilter === category
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300"
                  }`}
                >
                  {category}
                </button>
              ))}
              <button
                type="button"
                onClick={promptNewCategory}
                className="rounded-full border border-dashed border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-zinc-400"
              >
                + Category
              </button>
            </div>
          </div>

          {recipeSelectMode && visibleBookRecipes.length > 0 ? (
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={toggleSelectAllVisible}
                className="text-xs font-medium text-zinc-900 underline-offset-2 hover:underline"
              >
                {allVisibleSelected ? "Deselect all visible" : "Select all visible"}
              </button>
              {selectedRecipeIds.size > 0 ? (
                <span className="text-xs text-zinc-600">
                  {selectedRecipeIds.size} selected
                </span>
              ) : null}
            </div>
          ) : null}

          {syncStatus ? (
            <div
              className="mb-5 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm text-zinc-700"
              role="status"
              aria-live="polite"
            >
              {syncStatus}
            </div>
          ) : null}

          {bookRecipes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-200 bg-[#F7F5F2] px-4 py-10 text-center text-sm text-zinc-500">
              Sync Paprika or import a backup to fill your Recipe Book.
            </p>
          ) : visibleBookRecipes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-200 bg-[#F7F5F2] px-4 py-10 text-center text-sm text-zinc-500">
              No recipes match this search or filter.
            </p>
          ) : (
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {visibleBookRecipes.map((recipe) => {
                const pantryHits = pantryMatchKeywords(
                  activePantryNames,
                  recipe.ingredients_text,
                );
                const highlighted = rouletteId === recipe.id;
                const isSelected = selectedRecipeIds.has(recipe.id);
                const deepLink = paprikaDeepLink(recipe);
                const visibleCategories = recipe.categories.slice(0, 2);
                const extraCategoryCount = Math.max(0, recipe.categories.length - 2);

                return (
                  <li key={recipe.id} className="group relative">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => activateRecipeCard(recipe)}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter" && e.key !== " ") return;
                        e.preventDefault();
                        activateRecipeCard(recipe);
                      }}
                      className={`w-full cursor-pointer overflow-hidden rounded-xl border bg-white text-left shadow-sm transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 ${
                        isSelected
                          ? "border-zinc-900 ring-2 ring-zinc-900/25"
                          : highlighted
                            ? "border-amber-400 ring-2 ring-amber-200/80"
                            : "border-stone-200 hover:border-stone-300"
                      }`}
                    >
                      <div className="relative h-32 bg-gradient-to-br from-stone-100 to-amber-50">
                        {recipe.photo_url ? (
                          <Image
                            src={recipe.photo_url}
                            alt=""
                            fill
                            className="object-cover"
                            sizes="(max-width: 640px) 50vw, 20vw"
                            unoptimized
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center font-mono text-[9px] uppercase tracking-[0.18em] text-stone-400">
                            Recipe
                          </div>
                        )}
                        <div
                          className={`absolute left-2 top-2 z-20 transition ${
                            recipeSelectMode
                              ? "opacity-100"
                              : "opacity-0 group-hover:opacity-100"
                          }`}
                        >
                          <button
                            type="button"
                            aria-label={isSelected ? "Deselect recipe" : "Select recipe"}
                            aria-pressed={isSelected}
                            className={`flex size-6 items-center justify-center rounded-md border shadow-sm ${
                              isSelected
                                ? "border-zinc-900 bg-zinc-900 text-white"
                                : "border-zinc-300 bg-white text-zinc-900"
                            }`}
                            onClick={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              toggleRecipeSelect(recipe.id);
                            }}
                          >
                            {isSelected ? (
                              <Check className="size-3.5" strokeWidth={3} />
                            ) : null}
                          </button>
                        </div>
                      </div>
                      <div className="p-3">
                        <h3 className="text-sm font-medium leading-snug text-zinc-900 line-clamp-2">
                          {recipe.title}
                        </h3>
                        <p className="mt-1 text-[11px] text-zinc-500">
                          {[recipe.prep_time, recipe.cook_time].filter(Boolean).join(" · ") ||
                            "—"}
                        </p>
                        {recipe.categories.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {visibleCategories.map((category) => {
                              const active = recipeHasCategory(recipe, category);
                              return (
                                <button
                                  key={category}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleToggleRecipeCategory(
                                      recipe,
                                      category,
                                      !active,
                                    );
                                  }}
                                  className={`rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${
                                    active
                                      ? "border-zinc-800 bg-zinc-100 text-zinc-800"
                                      : "border-zinc-200 bg-white text-zinc-600"
                                  }`}
                                >
                                  {category}
                                </button>
                              );
                            })}
                            {extraCategoryCount > 0 ? (
                              <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-600">
                                +{extraCategoryCount}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                        {pantryHits.length > 0 ? (
                          <span className="mt-2 inline-block rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[9px] font-medium text-emerald-800">
                            Pantry match
                          </span>
                        ) : null}
                        <div className="mt-2 flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void markCooked(recipe);
                            }}
                            className="rounded-md bg-zinc-900 px-2 py-1 text-[10px] font-medium text-white hover:bg-zinc-800"
                          >
                            Cooked! (+{recipe.reward_points} pts)
                          </button>
                          {deepLink ? (
                            <a
                              href={deepLink}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-0.5 rounded-md border border-zinc-200 px-2 py-1 text-[10px] font-medium text-zinc-700 hover:bg-zinc-50"
                            >
                              <ExternalLink className="size-3" /> Paprika
                            </a>
                          ) : null}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void removeRecipe(recipe);
                            }}
                            className="rounded-md border border-zinc-200 px-2 py-1 text-[10px] text-zinc-600 hover:bg-zinc-50"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {recipes.some((r) => r.is_cooked) ? (
            <div className="mt-8 border-t border-stone-100 pt-6">
              <h3 className="mb-2 text-sm font-semibold text-zinc-700">Cooked archive</h3>
              <ul className="space-y-2">
                {recipes
                  .filter((r) => r.is_cooked)
                  .map((recipe) => (
                    <li
                      key={recipe.id}
                      className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-2 text-sm"
                    >
                      <span className="text-zinc-600">{recipe.title}</span>
                      <button
                        type="button"
                        onClick={() => void undoCooked(recipe)}
                        className="text-xs font-medium text-zinc-700 underline-offset-2 hover:underline"
                      >
                        Undo cooked
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
        </section>
      </div>

      {detailRecipe ? (
        <RecipeDetailModal
          recipe={detailRecipe}
          assignableCategories={assignableCategories}
          pantryNames={activePantryNames}
          onClose={() => setDetailRecipeId(null)}
          onToggleCategory={(recipe, category, assigned) => {
            void handleToggleRecipeCategory(recipe, category, assigned);
          }}
          onMarkCooked={(recipe) => void markCooked(recipe)}
          onUndoCooked={(recipe) => void undoCooked(recipe)}
          onDelete={(recipe) => void removeRecipe(recipe)}
        />
      ) : null}

      {selectedRecipeIds.size > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-50 border-t border-stone-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur sm:px-6 sm:py-4">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-zinc-900">
              {selectedRecipeIds.size} recipe{selectedRecipeIds.size === 1 ? "" : "s"}{" "}
              selected
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                list="kitchen-recipe-bulk-categories"
                value={bulkCategoryValue}
                onChange={(e) => setBulkCategoryValue(e.target.value)}
                placeholder="Category…"
                className="h-9 min-w-[10rem] rounded-lg border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-400"
              />
              <datalist id="kitchen-recipe-bulk-categories">
                {recipeFilterPills.map((category) => (
                  <option key={category} value={category} />
                ))}
              </datalist>
              <button
                type="button"
                disabled={bulkCategoryBusy}
                onClick={() => void runBulkCategoryAction("add")}
                className="rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
              >
                + Add Category
              </button>
              <button
                type="button"
                disabled={bulkCategoryBusy}
                onClick={() => void runBulkCategoryAction("remove")}
                className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
              >
                Remove Category
              </button>
              <button
                type="button"
                disabled={bulkCategoryBusy}
                onClick={() => setSelectedRecipeIds(new Set())}
                className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-50 disabled:opacity-60"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div
          className={`fixed left-1/2 z-[60] max-w-sm -translate-x-1/2 rounded-xl border border-zinc-200 bg-zinc-900 px-4 py-3 text-center text-sm text-white shadow-lg ${
            selectedRecipeIds.size > 0 ? "bottom-24" : "bottom-6"
          }`}
          role="status"
        >
          {toast}
        </div>
      ) : null}
    </main>
  );
}