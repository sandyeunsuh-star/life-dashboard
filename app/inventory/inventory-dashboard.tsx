"use client";

import {
  ArrowLeft,
  Archive,
  Grid2X2,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";

import { InventoryCollectionsFilterBar } from "@/app/inventory/inventory-collections-filter-bar";
import { InventoryCsvImportModal } from "@/app/inventory/inventory-csv-import-modal";
import { InventoryItemModal } from "@/app/inventory/inventory-item-modal";
import { InventoryCollectionCover } from "@/components/inventory/inventory-collection-cover";
import {
  InventoryQuantityPill,
  InventoryScrapsBadge,
} from "@/components/inventory/inventory-quantity-badges";
import { InventoryItemsSortSelect } from "@/components/inventory/inventory-items-sort-select";
import { InventoryItemThumbnail } from "@/components/inventory/inventory-item-thumbnail";
import { InventoryPurchaseDateBadge } from "@/components/inventory/inventory-purchase-date-badge";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  bulkInsertInventoryItems,
  deleteInventoryCollection,
  deleteInventoryItem,
  saveInventoryCollection,
  saveInventoryCollectionCustomFieldDefs,
  saveInventoryItem,
} from "@/lib/supabase/queries/inventory";
import {
  createCustomFieldDef,
  formatInventoryCustomFieldDisplayValue,
  optionsToCommaSeparated,
  parseDropdownOptions,
} from "@/lib/inventory/custom-field-defs";
import {
  emptyInventoryCollectionFilters,
  filterInventoryCollections,
  inventoryStatsByCollection,
  type InventoryCollectionFilterState,
} from "@/lib/inventory/filter-inventory-collections";
import { formatInventoryPurchaseDate } from "@/lib/inventory/purchase-date";
import {
  sortInventoryItems,
  type InventoryItemSort,
} from "@/lib/inventory/sort-inventory-items";
import { InventoryCustomFieldTypeToggle } from "@/components/inventory/inventory-custom-field-type-toggle";
import type {
  InventoryCollection,
  InventoryCollectionInput,
  InventoryCustomFieldDef,
  InventoryCustomFieldType,
  InventoryItem,
  InventoryItemInput,
  InventoryStatus,
} from "@/lib/supabase/types/inventory";
import {
  useViewLayoutPreference,
  VIEW_LAYOUT_STORAGE,
} from "@/lib/ui/view-layout";

type CollectionFormState = {
  id?: string;
  title: string;
  subtitle: string;
  description: string;
  icon: string;
  cover_image_url: string;
  custom_field_defs: InventoryCustomFieldDef[];
};

function collectionItemCounts(items: InventoryItem[]) {
  return {
    owned: items.filter((item) => item.status === "owned").length,
    wishlist: items.filter((item) => item.status === "wishlist").length,
  };
}

function StatusBadge({ status }: { status: InventoryStatus }) {
  return (
    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${status === "owned" ? "border-zinc-200 bg-zinc-100 text-zinc-700" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
      {status === "owned" ? "Owned" : "Wishlist"}
    </span>
  );
}

export function InventoryDashboard({
  initialCollections,
  initialItems,
}: {
  initialCollections: InventoryCollection[];
  initialItems: InventoryItem[];
}) {
  const supabase = createBrowserClientInstance();
  const [collections, setCollections] = useState(initialCollections);
  const [items, setItems] = useState(initialItems);
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
  const [collectionForm, setCollectionForm] = useState<CollectionFormState | null>(null);
  const [manageFields, setManageFields] = useState(false);
  const [itemModal, setItemModal] = useState<InventoryItem | "new" | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [shelfFilters, setShelfFilters] = useState<InventoryCollectionFilterState>(
    emptyInventoryCollectionFilters,
  );
  const [collectionViewLayout, setCollectionViewLayout] = useViewLayoutPreference(
    VIEW_LAYOUT_STORAGE.inventoryCollections,
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | InventoryStatus>("all");
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [itemSort, setItemSort] = useState<InventoryItemSort>("recently_added");
  const [view, setView] = useState<"grid" | "table">("grid");
  const [toast, setToast] = useState<string | null>(null);
  const activeCollection = collections.find((entry) => entry.id === activeCollectionId) ?? null;
  const activeItems = useMemo(
    () => items.filter((item) => item.collection_id === activeCollectionId),
    [items, activeCollectionId],
  );

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 4200);
  }

  function showError(error: unknown) {
    showToast(formatSupabaseError(error));
  }

  async function saveCollection(values: InventoryCollectionInput, id?: string) {
    const result = await saveInventoryCollection(supabase, values, id);
    if (result.error || !result.data) throw result.error ?? new Error("Could not save collection.");
    setCollections((current) => id
      ? current.map((entry) => entry.id === result.data!.id ? result.data! : entry)
      : [result.data!, ...current]);
    return result.data;
  }

  async function submitCollection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!collectionForm) return;
    try {
      const saved = await saveCollection(collectionForm, collectionForm.id);
      setCollectionForm(null);
      if (!collectionForm.id) setActiveCollectionId(saved.id);
    } catch (error) {
      showError(error);
    }
  }

  async function removeCollection(collection: InventoryCollection) {
    if (!window.confirm(`Delete “${collection.title}” and all its items?`)) return;
    const result = await deleteInventoryCollection(supabase, collection.id);
    if (result.error) {
      showError(result.error);
      return;
    }
    setCollections((current) => current.filter((entry) => entry.id !== collection.id));
    setItems((current) => current.filter((entry) => entry.collection_id !== collection.id));
    if (activeCollectionId === collection.id) setActiveCollectionId(null);
  }

  async function saveItem(values: Omit<InventoryItemInput, "collection_id">) {
    if (!activeCollection) return;
    const editing = itemModal && itemModal !== "new" ? itemModal : null;
    const result = await saveInventoryItem(
      supabase,
      { ...values, collection_id: activeCollection.id },
      editing?.id,
    );
    if (result.error || !result.data) throw result.error ?? new Error("Could not save item.");
    setItems((current) => editing
      ? current.map((entry) => entry.id === result.data!.id ? result.data! : entry)
      : [...current, result.data!]);
    setItemModal(null);
  }

  async function removeItem(item: InventoryItem) {
    if (!window.confirm(`Delete “${item.name}”?`)) return;
    const result = await deleteInventoryItem(supabase, item.id);
    if (result.error) {
      showError(result.error);
      return;
    }
    setItems((current) => current.filter((entry) => entry.id !== item.id));
    setItemModal(null);
  }

  async function addCustomField(input: {
    label: string;
    type?: InventoryCustomFieldType;
    options?: string[];
  }) {
    if (!activeCollection) return null;
    const field = createCustomFieldDef(input);
    try {
      const saved = await saveCollection(
        { ...activeCollection, custom_field_defs: [...activeCollection.custom_field_defs, field] },
        activeCollection.id,
      );
      return saved.custom_field_defs.find((entry) => entry.id === field.id) ?? field;
    } catch (error) {
      showError(error);
      return null;
    }
  }

  async function updateCustomFieldDef(field: InventoryCustomFieldDef) {
    if (!activeCollection) return null;
    try {
      const defs = activeCollection.custom_field_defs.map((entry) =>
        entry.id === field.id ? field : entry,
      );
      const saved = await saveCollection(
        { ...activeCollection, custom_field_defs: defs },
        activeCollection.id,
      );
      return saved.custom_field_defs.find((entry) => entry.id === field.id) ?? field;
    } catch (error) {
      showError(error);
      return null;
    }
  }

  async function importItems(
    definitions: InventoryCustomFieldDef[],
    rows: Omit<InventoryItem, "id" | "user_id" | "collection_id" | "created_at" | "updated_at">[],
  ) {
    if (!activeCollection) return;
    const currentDefinitions = activeCollection.custom_field_defs;
    const merged = [...currentDefinitions];
    for (const definition of definitions) {
      if (!merged.some((field) => field.id === definition.id)) merged.push(definition);
    }
    const savedCollection = await saveCollection(
      { ...activeCollection, custom_field_defs: merged },
      activeCollection.id,
    );
    const result = await bulkInsertInventoryItems(supabase, activeCollection.id, rows);
    if (result.error) throw result.error;
    setCollections((current) => current.map((entry) => entry.id === savedCollection.id ? savedCollection : entry));
    setItems((current) => [...current, ...(result.data ?? [])]);
    setCsvOpen(false);
    showToast(`Imported ${result.data?.length ?? 0} items.`);
  }

  const collectionStats = useMemo(
    () => inventoryStatsByCollection(items),
    [items],
  );
  const visibleCollections = useMemo(
    () => filterInventoryCollections(collections, items, shelfFilters),
    [collections, items, shelfFilters],
  );
  const allTags = Array.from(new Set(activeItems.flatMap((item) => item.tags))).sort((a, b) => a.localeCompare(b));
  const detailSearch = search.trim().toLowerCase();
  const filteredItems = useMemo(() => {
    const filtered = activeItems.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (tagFilter && !item.tags.includes(tagFilter)) return false;
      if (!detailSearch) return true;
      const purchaseLabel = formatInventoryPurchaseDate(item.purchase_date);
      return [
        item.name,
        item.status,
        item.notes,
        item.purchase_date,
        purchaseLabel,
        ...item.tags,
        ...Object.values(item.custom_fields),
      ].some((value) => value?.toLowerCase().includes(detailSearch));
    });
    return sortInventoryItems(filtered, itemSort);
  }, [activeItems, detailSearch, itemSort, statusFilter, tagFilter]);

  return (
    <main className="mx-auto w-full max-w-7xl px-3 py-6 pb-24 sm:px-6 sm:py-10">
      {!activeCollection ? (
        <>
          <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Inventory</h1>
              <p className="mt-1 text-sm text-zinc-500">Casual collections, custom fields &amp; spreadsheet imports</p>
            </div>
            <button type="button" onClick={() => setCollectionForm({ title: "", subtitle: "", description: "", icon: "", cover_image_url: "", custom_field_defs: [] })} className="inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800">
              <Plus className="size-4" /> New Collection
            </button>
          </header>

          <InventoryCollectionsFilterBar
            filters={shelfFilters}
            filteredCount={visibleCollections.length}
            totalCount={collections.length}
            viewLayout={collectionViewLayout}
            onViewLayoutChange={setCollectionViewLayout}
            onChange={setShelfFilters}
            onClear={() => setShelfFilters(emptyInventoryCollectionFilters)}
          />

          {collections.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-5 py-14 text-center">
              <Archive className="mx-auto size-8 text-zinc-400" />
              <h2 className="mt-3 text-sm font-semibold text-zinc-800">Start a collection</h2>
              <p className="mt-1 text-sm text-zinc-500">Create a personal collection for anything you want to keep track of.</p>
              <button type="button" onClick={() => setCollectionForm({ title: "", subtitle: "", description: "", icon: "", cover_image_url: "", custom_field_defs: [] })} className="mt-4 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"><Plus className="mr-1 inline size-4" />New Collection</button>
            </div>
          ) : visibleCollections.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white px-5 py-12 text-center">
              <p className="text-sm font-medium text-zinc-900">No collections match your filters</p>
              <button type="button" onClick={() => setShelfFilters(emptyInventoryCollectionFilters)} className="mt-3 text-sm font-medium text-zinc-900 underline">Clear filters</button>
            </div>
          ) : collectionViewLayout === "list" ? (
            <InventoryCollectionsListTable
              collections={visibleCollections}
              items={items}
              collectionStats={collectionStats}
              onOpen={(id) => {
                setActiveCollectionId(id);
                setSearch("");
                setStatusFilter("all");
                setTagFilter(null);
                setItemSort("recently_added");
              }}
              onEdit={(collection) =>
                setCollectionForm({
                  id: collection.id,
                  title: collection.title,
                  subtitle: collection.subtitle ?? "",
                  description: collection.description ?? "",
                  icon: collection.icon ?? "",
                  cover_image_url: collection.cover_image_url ?? "",
                  custom_field_defs: collection.custom_field_defs,
                })
              }
              onDelete={(collection) => void removeCollection(collection)}
            />
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
              {visibleCollections.map((collection) => {
                const collectionItems = items
                  .filter((item) => item.collection_id === collection.id)
                  .sort((a, b) => a.created_at.localeCompare(b.created_at));
                const counts = collectionItemCounts(collectionItems);
                const stats = collectionStats.get(collection.id) ?? {
                  total: collectionItems.length,
                  owned: counts.owned,
                  wishlist: counts.wishlist,
                  hasScraps: collectionItems.some((item) => item.has_scraps),
                };
                return (
                  <article
                    key={collection.id}
                    onClick={() => {
                      setActiveCollectionId(collection.id);
                      setSearch("");
                      setStatusFilter("all");
                      setTagFilter(null);
                      setItemSort("recently_added");
                    }}
                    className="group cursor-pointer overflow-hidden rounded-2xl border border-zinc-200 bg-white transition hover:border-zinc-300 hover:shadow-sm"
                  >
                    <div className="relative">
                      <InventoryCollectionCover
                        coverImageUrl={collection.cover_image_url}
                        previewItems={collectionItems}
                      />
                      <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1.5 bg-gradient-to-t from-black/25 to-transparent p-3 opacity-100 sm:opacity-0 sm:transition group-hover:opacity-100" onClick={(event) => event.stopPropagation()}>
                        <button type="button" onClick={() => setCollectionForm({ id: collection.id, title: collection.title, subtitle: collection.subtitle ?? "", description: collection.description ?? "", icon: collection.icon ?? "", cover_image_url: collection.cover_image_url ?? "", custom_field_defs: collection.custom_field_defs })} className="rounded-lg border border-white/70 bg-white/95 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-white">Edit</button>
                        <button type="button" onClick={() => void removeCollection(collection)} className="rounded-lg border border-white/70 bg-white/95 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-white">Delete</button>
                      </div>
                    </div>
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="truncate text-base font-semibold text-zinc-900">{collection.icon ? `${collection.icon} ` : ""}{collection.title}</h2>
                          {collection.subtitle ? <p className="mt-0.5 truncate text-sm text-zinc-600">{collection.subtitle}</p> : null}
                          <p className="mt-1 text-xs text-zinc-500">{stats.owned} owned · {stats.wishlist} wishlist</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-zinc-100 px-2 py-1 text-[10px] font-medium text-zinc-600">{stats.total} items</span>
                      </div>
                      {collection.custom_field_defs.length ? <div className="mt-3 flex flex-wrap gap-1.5">{collection.custom_field_defs.slice(0, 5).map((field) => <span key={field.id} className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] text-zinc-500">{field.label}</span>)}</div> : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          <button type="button" onClick={() => { setActiveCollectionId(null); setSearch(""); }} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-500 hover:text-zinc-900">
            <ArrowLeft className="size-4" /> Inventory
          </button>
          <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">{activeCollection.icon ? `${activeCollection.icon} ` : ""}{activeCollection.title}</h1>
              {activeCollection.subtitle ? <p className="mt-1 max-w-2xl text-sm font-medium text-zinc-600">{activeCollection.subtitle}</p> : null}
              {activeCollection.description ? <p className="mt-1 max-w-2xl text-sm text-zinc-500">{activeCollection.description}</p> : null}
              <p className="mt-2 text-xs text-zinc-500">{activeItems.length} items · {collectionItemCounts(activeItems).owned} owned · {collectionItemCounts(activeItems).wishlist} wishlist</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setItemModal("new")} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-sm font-medium text-white hover:bg-zinc-800"><Plus className="size-4" /> Add Item</button>
              <button type="button" onClick={() => setCsvOpen(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50"><Upload className="size-4" /> Import CSV</button>
              <button type="button" onClick={() => setManageFields(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50"><SlidersHorizontal className="size-4" /> Manage Fields</button>
            </div>
          </header>
          <div className="mb-5 space-y-3">
            <label className="relative block max-w-xl"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${activeCollection.title}`} className="h-10 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 outline-none focus:border-zinc-400" /></label>
            <div className="flex flex-wrap items-center gap-2">
              {(["all", "owned", "wishlist"] as const).map((value) => <button key={value} type="button" onClick={() => setStatusFilter(value)} className={`rounded-full border px-3 py-1.5 text-xs font-medium capitalize ${statusFilter === value ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"}`}>{value === "all" ? "All" : value === "owned" ? "Owned" : "Wishlist"}</button>)}
              <span className="ml-1 h-5 border-l border-zinc-200" />
              <button type="button" onClick={() => setTagFilter(null)} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${tagFilter === null ? "border-zinc-300 bg-zinc-100 text-zinc-900" : "border-zinc-200 bg-white text-zinc-600"}`}>All tags</button>
              {allTags.map((tag) => <button key={tag} type="button" onClick={() => setTagFilter(tagFilter === tag ? null : tag)} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${tagFilter === tag ? "border-zinc-700 bg-zinc-700 text-white" : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"}`}>{tag}</button>)}
              <InventoryItemsSortSelect value={itemSort} onChange={setItemSort} />
              <span className="ml-auto flex rounded-lg border border-zinc-200 bg-white p-0.5">
                <button type="button" onClick={() => setView("grid")} aria-label="Card grid view" aria-pressed={view === "grid"} className={`rounded-md p-1.5 ${view === "grid" ? "bg-zinc-100 text-zinc-900" : "text-zinc-400 hover:text-zinc-700"}`}><Grid2X2 className="size-4" /></button>
                <button type="button" onClick={() => setView("table")} aria-label="Compact table view" aria-pressed={view === "table"} className={`rounded-md p-1.5 ${view === "table" ? "bg-zinc-100 text-zinc-900" : "text-zinc-400 hover:text-zinc-700"}`}><List className="size-4" /></button>
              </span>
            </div>
          </div>

          {!filteredItems.length ? <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-5 py-12 text-center"><Archive className="mx-auto size-7 text-zinc-400" /><p className="mt-3 text-sm font-medium text-zinc-800">{activeItems.length ? "No items match these filters" : "No items yet"}</p><p className="mt-1 text-xs text-zinc-500">{activeItems.length ? "Try clearing a filter or search." : "Add an item or import a spreadsheet to get started."}</p></div> : view === "grid" ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredItems.map((item) => (
                <article key={item.id} onClick={() => setItemModal(item)} className="cursor-pointer overflow-hidden rounded-xl border border-zinc-200 bg-white transition hover:border-zinc-300 hover:shadow-sm">
                  <InventoryItemThumbnail
                    item={item}
                    placeholderIcon={activeCollection.icon}
                    fit="contain"
                    framed
                    className="h-52 w-full"
                  />
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="min-w-0 break-words text-sm font-semibold text-zinc-900">{item.name}</h2>
                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                        <InventoryQuantityPill item={item} />
                        <InventoryScrapsBadge item={item} />
                        <StatusBadge status={item.status} />
                      </div>
                    </div>
                    {item.tags.length || item.purchase_date ? (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {item.tags.map((tag) => (
                          <span key={tag} className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] text-zinc-600">
                            {tag}
                          </span>
                        ))}
                        <InventoryPurchaseDateBadge purchaseDate={item.purchase_date} />
                      </div>
                    ) : null}
                    {activeCollection.custom_field_defs.some((field) => item.custom_fields[field.id]) ? <div className="mt-2 flex flex-wrap gap-1.5">{activeCollection.custom_field_defs.filter((field) => item.custom_fields[field.id]).map((field) => <span key={field.id} className="rounded-md bg-zinc-100 px-2 py-1 text-[10px] text-zinc-600">{field.label}: <span className="font-medium text-zinc-800">{formatInventoryCustomFieldDisplayValue(field, item.custom_fields[field.id])}</span></span>)}</div> : null}
                    {item.notes ? <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-zinc-500">{item.notes}</p> : null}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-zinc-50 text-[11px] font-medium uppercase tracking-wide text-zinc-500"><tr><th className="w-12 px-3 py-3" /><th className="px-3 py-3">Name</th><th className="whitespace-nowrap px-3 py-3">Purchase Date</th><th className="px-3 py-3">Qty</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Tags</th>{activeCollection.custom_field_defs.map((field) => <th key={field.id} className="px-3 py-3">{field.label}</th>)}<th className="px-3 py-3">Notes</th></tr></thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredItems.map((item) => <tr key={item.id} onClick={() => setItemModal(item)} className="cursor-pointer hover:bg-zinc-50">
                    <td className="px-3 py-3">
                      <InventoryItemThumbnail
                        item={item}
                        placeholderIcon={activeCollection.icon}
                        fit="contain"
                        framed
                        className="size-10 shrink-0 overflow-hidden rounded-lg !p-1.5"
                        imageClassName="size-full"
                      />
                    </td>
                    <td className="max-w-64 px-3 py-3 font-medium text-zinc-900">{item.name}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs text-zinc-600">
                      {formatInventoryPurchaseDate(item.purchase_date) || "—"}
                    </td>
                    <td className="px-3 py-3 text-xs tabular-nums text-zinc-700">
                      {item.status === "wishlist" ? "—" : (
                        <span className="inline-flex items-center gap-1">
                          {item.quantity}
                          <InventoryScrapsBadge item={item} />
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3"><StatusBadge status={item.status} /></td>
                    <td className="max-w-48 px-3 py-3 text-xs text-zinc-600">{item.tags.join(", ") || "—"}</td>
                    {activeCollection.custom_field_defs.map((field) => <td key={field.id} className="max-w-40 px-3 py-3 text-xs text-zinc-600">{formatInventoryCustomFieldDisplayValue(field, item.custom_fields[field.id]) || "—"}</td>)}
                    <td className="max-w-64 truncate px-3 py-3 text-xs text-zinc-500">{item.notes || "—"}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {collectionForm ? (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-zinc-900/30 p-0 sm:items-center sm:p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCollectionForm(null); }}>
          <form onSubmit={submitCollection} className="w-full max-w-lg rounded-t-2xl border border-zinc-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-semibold text-zinc-900">{collectionForm.id ? "Edit collection" : "New collection"}</h2><button type="button" onClick={() => setCollectionForm(null)} className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100" aria-label="Close"><X className="size-4" /></button></div>
            <div className="space-y-4">
              <label className="block text-sm font-medium text-zinc-700">Title<input autoFocus required value={collectionForm.title} onChange={(event) => setCollectionForm({ ...collectionForm, title: event.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-400" /></label>
              <label className="block text-sm font-medium text-zinc-700">Subtitle <span className="font-normal text-zinc-400">optional</span><input value={collectionForm.subtitle} onChange={(event) => setCollectionForm({ ...collectionForm, subtitle: event.target.value })} placeholder="Short line under the title" className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-400" /></label>
              <label className="block text-sm font-medium text-zinc-700">Description <span className="font-normal text-zinc-400">optional</span><textarea rows={2} value={collectionForm.description} onChange={(event) => setCollectionForm({ ...collectionForm, description: event.target.value })} className="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400" /></label>
              <label className="block text-sm font-medium text-zinc-700">Icon / emoji <span className="font-normal text-zinc-400">optional</span><input value={collectionForm.icon} onChange={(event) => setCollectionForm({ ...collectionForm, icon: event.target.value })} placeholder="📚" className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-400" /></label>
              <label className="block text-sm font-medium text-zinc-700">Cover image URL <span className="font-normal text-zinc-400">optional</span><input type="url" value={collectionForm.cover_image_url} onChange={(event) => setCollectionForm({ ...collectionForm, cover_image_url: event.target.value })} placeholder="https://…" className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-400" /></label>
            </div>
            <div className="mt-5 flex justify-end gap-2 border-t border-zinc-100 pt-4"><button type="button" onClick={() => setCollectionForm(null)} className="h-10 rounded-lg border border-zinc-200 px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50">Cancel</button><button type="submit" className="h-10 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800">Save collection</button></div>
          </form>
        </div>
      ) : null}

      {activeCollection && manageFields ? (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-zinc-900/30 p-0 sm:items-center sm:p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setManageFields(false); }}>
          <ManageFieldsModal collection={activeCollection} onClose={() => setManageFields(false)} onSave={async (definitions) => {
            try {
              const result = await saveInventoryCollectionCustomFieldDefs(
                supabase,
                activeCollection.id,
                activeCollection.custom_field_defs,
                definitions,
              );
              if (result.error || !result.data?.collection) {
                throw result.error ?? new Error("Could not save custom fields.");
              }
              const { collection, updatedItems } = result.data;
              setCollections((current) =>
                current.map((entry) => (entry.id === collection.id ? collection : entry)),
              );
              if (updatedItems.length) {
                const byId = new Map(updatedItems.map((entry) => [entry.id, entry]));
                setItems((current) =>
                  current.map((entry) => byId.get(entry.id) ?? entry),
                );
              }
              setManageFields(false);
              showToast("Custom fields saved.");
            } catch (error) { showError(error); }
          }} />
        </div>
      ) : null}

      {activeCollection && itemModal ? <InventoryItemModal
        key={`${activeCollection.id}-${itemModal === "new" ? "new" : itemModal.id}`}
        collection={activeCollection}
        item={itemModal === "new" ? null : itemModal}
        onClose={() => setItemModal(null)}
        onSave={saveItem}
        onDelete={itemModal === "new" ? undefined : () => removeItem(itemModal)}
        onAddField={addCustomField}
        onUpdateFieldDef={updateCustomFieldDef}
      /> : null}
      {activeCollection && csvOpen ? <InventoryCsvImportModal collection={activeCollection} onClose={() => setCsvOpen(false)} onImport={importItems} /> : null}
      {toast ? <div role="status" className="fixed bottom-5 left-1/2 z-[90] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-800 shadow-lg">{toast}</div> : null}
    </main>
  );
}

const COLLECTIONS_LIST_GRID =
  "grid-cols-[72px_minmax(0,1fr)_88px_88px_88px_124px]";

function InventoryCollectionsListTable({
  collections,
  items,
  collectionStats,
  onOpen,
  onEdit,
  onDelete,
}: {
  collections: InventoryCollection[];
  items: InventoryItem[];
  collectionStats: ReturnType<typeof inventoryStatsByCollection>;
  onOpen: (id: string) => void;
  onEdit: (collection: InventoryCollection) => void;
  onDelete: (collection: InventoryCollection) => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
      <div
        className={`hidden items-center gap-3 border-b border-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-900 md:grid ${COLLECTIONS_LIST_GRID}`}
      >
        <span aria-hidden />
        <span>Collection</span>
        <span className="text-right tabular-nums">Owned</span>
        <span className="text-right tabular-nums">Wishlist</span>
        <span className="text-right tabular-nums">Total</span>
        <span aria-hidden />
      </div>
      <ul className="divide-y divide-zinc-100">
        {collections.map((collection) => {
          const collectionItems = items.filter(
            (item) => item.collection_id === collection.id,
          );
          const stats = collectionStats.get(collection.id) ?? {
            total: collectionItems.length,
            owned: 0,
            wishlist: 0,
            hasScraps: false,
          };
          return (
            <li
              key={collection.id}
              className={`flex items-center gap-2 px-3 py-2.5 transition hover:bg-zinc-50 sm:gap-3 sm:px-4 md:grid md:items-center md:gap-3 ${COLLECTIONS_LIST_GRID}`}
            >
              <button
                type="button"
                onClick={() => onOpen(collection.id)}
                className="flex min-w-0 flex-1 items-center gap-3 text-left md:contents"
              >
                <InventoryCollectionCover
                  coverImageUrl={collection.cover_image_url}
                  previewItems={collectionItems}
                  variant="inline"
                />
                <div className="min-w-0 flex-1 md:contents">
                  <div className="min-w-0">
                    <span className="block truncate text-sm font-medium text-zinc-900">
                      {collection.icon ? `${collection.icon} ` : ""}
                      {collection.title}
                    </span>
                    {collection.subtitle ? (
                      <span className="mt-0.5 block truncate text-xs text-zinc-600">
                        {collection.subtitle}
                      </span>
                    ) : null}
                  </div>
                  <span className="hidden text-right text-sm tabular-nums text-zinc-900 md:block">
                    {stats.owned}
                  </span>
                  <span className="hidden text-right text-sm tabular-nums text-zinc-900 md:block">
                    {stats.wishlist}
                  </span>
                  <span className="hidden text-right text-sm font-medium tabular-nums text-zinc-900 md:block">
                    {stats.total}
                  </span>
                </div>
              </button>
              <CollectionListRowActions
                owned={stats.owned}
                wishlist={stats.wishlist}
                total={stats.total}
                onEdit={() => onEdit(collection)}
                onDelete={() => onDelete(collection)}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CollectionListRowActions({
  owned,
  wishlist,
  total,
  onEdit,
  onDelete,
}: {
  owned: number;
  wishlist: number;
  total: number;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex shrink-0 flex-col items-end gap-1 md:flex-row md:items-center md:gap-2">
      <span className="text-xs tabular-nums text-zinc-600 md:hidden">
        {owned} owned · {wishlist} wish · {total} total
      </span>
      <div className="flex gap-1">
        <button
          type="button"
          onClick={onEdit}
          className="rounded-lg border border-zinc-200 px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="rounded-lg border border-zinc-200 px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
        >
          Delete
        </button>
      </div>
    </div>
  );
}

function fieldsWithParsedOptionDrafts(
  fields: InventoryCustomFieldDef[],
  optionsDraftById: Record<string, string>,
): InventoryCustomFieldDef[] {
  return fields.map((field) => {
    if (field.type !== "dropdown") return field;
    const draft = optionsDraftById[field.id];
    if (draft === undefined) return field;
    return { ...field, options: parseDropdownOptions(draft) };
  });
}

function ManageFieldsModal({
  collection,
  onClose,
  onSave,
}: {
  collection: InventoryCollection;
  onClose: () => void;
  onSave: (definitions: InventoryCustomFieldDef[]) => Promise<void>;
}) {
  const [fields, setFields] = useState(collection.custom_field_defs);
  const [optionsDraftById, setOptionsDraftById] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const field of collection.custom_field_defs) {
      if (field.type === "dropdown") {
        initial[field.id] = optionsToCommaSeparated(field.options);
      }
    }
    return initial;
  });
  const [newLabel, setNewLabel] = useState("");
  const [newType, setNewType] = useState<InventoryCustomFieldType>("text");
  const [newOptionsText, setNewOptionsText] = useState("");
  const [busy, setBusy] = useState(false);

  function patchField(id: string, patch: Partial<InventoryCustomFieldDef>) {
    setFields((current) =>
      current.map((entry) => {
        if (entry.id !== id) return entry;
        const next = { ...entry, ...patch };
        if (next.type === "dropdown") {
          return { ...next, type: "dropdown", options: next.options ?? [] };
        }
        if (next.type === "date") {
          const { options: _options, ...dateField } = next;
          return { ...dateField, type: "date" };
        }
        const { options: _options, ...textField } = next;
        return { ...textField, type: "text" };
      }),
    );
  }

  function removeField(id: string, label: string) {
    if (
      !window.confirm(
        `Remove “${label.trim() || "this field"}”? Saved values on every item in this collection will be deleted.`,
      )
    ) {
      return;
    }
    setFields((current) => current.filter((entry) => entry.id !== id));
    setOptionsDraftById((current) => {
      const { [id]: _removed, ...rest } = current;
      return rest;
    });
  }

  function commitOptionsDraft(fieldId: string) {
    const draft = optionsDraftById[fieldId];
    if (draft === undefined) return;
    const parsed = parseDropdownOptions(draft);
    patchField(fieldId, { options: parsed });
    setOptionsDraftById((current) => ({
      ...current,
      [fieldId]: optionsToCommaSeparated(parsed),
    }));
  }

  function addField() {
    const label = newLabel.trim();
    if (!label || fields.some((field) => field.label.toLowerCase() === label.toLowerCase())) return;
    const created = createCustomFieldDef({
      label,
      type: newType,
      options: newType === "dropdown" ? parseDropdownOptions(newOptionsText) : undefined,
    });
    setFields((current) => [...current, created]);
    setNewLabel("");
    setNewType("text");
    setNewOptionsText("");
  }

  return (
    <section className="w-full max-w-lg rounded-t-2xl border border-zinc-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6" aria-label="Manage custom fields">
      <div className="mb-4 flex items-center justify-between"><div><h2 className="text-lg font-semibold text-zinc-900">Manage Fields</h2><p className="mt-1 text-xs text-zinc-500">Custom columns for {collection.title}</p></div><button type="button" onClick={onClose} className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100" aria-label="Close"><X className="size-4" /></button></div>
      <div className="max-h-80 space-y-3 overflow-y-auto">
        {fields.map((field) => (
          <div key={field.id} className="space-y-2 rounded-xl border border-zinc-100 bg-zinc-50/50 p-3">
            <div className="flex items-center gap-2">
              <input
                value={field.label}
                onChange={(event) => patchField(field.id, { label: event.target.value })}
                aria-label={`Rename ${field.label}`}
                className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-zinc-400"
              />
              <InventoryCustomFieldTypeToggle
                value={field.type}
                onChange={(type) => {
                  patchField(field.id, {
                    type,
                    options: type === "dropdown" ? (field.options ?? []) : undefined,
                  });
                  if (type === "dropdown") {
                    setOptionsDraftById((current) => ({
                      ...current,
                      [field.id]:
                        current[field.id] ?? optionsToCommaSeparated(field.options),
                    }));
                  } else {
                    setOptionsDraftById((current) => {
                      const { [field.id]: _removed, ...rest } = current;
                      return rest;
                    });
                  }
                }}
              />
              <button
                type="button"
                onClick={() => removeField(field.id, field.label)}
                className="rounded-lg p-2 text-zinc-500 hover:bg-rose-50 hover:text-rose-700"
                aria-label={`Delete ${field.label}`}
              >
                <X className="size-4" />
              </button>
            </div>
            {field.type === "dropdown" ? (
              <input
                value={optionsDraftById[field.id] ?? optionsToCommaSeparated(field.options)}
                onChange={(event) =>
                  setOptionsDraftById((current) => ({
                    ...current,
                    [field.id]: event.target.value,
                  }))
                }
                onBlur={() => commitOptionsDraft(field.id)}
                placeholder="Options (comma-separated), e.g. Blonde, Medium, Dark"
                aria-label={`Options for ${field.label}`}
                className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-zinc-400"
              />
            ) : null}
          </div>
        ))}
        {!fields.length ? <p className="py-3 text-sm text-zinc-500">No custom fields yet.</p> : null}
      </div>
      <div className="mt-4 space-y-2 rounded-xl border border-dashed border-zinc-200 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={newLabel}
            onChange={(event) => setNewLabel(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addField();
              }
            }}
            placeholder="New field name"
            className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-400"
          />
          <InventoryCustomFieldTypeToggle value={newType} onChange={setNewType} />
          <button
            type="button"
            onClick={addField}
            className="inline-flex h-10 items-center gap-1 rounded-lg border border-zinc-200 px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <Plus className="size-4" /> Add
          </button>
        </div>
        {newType === "dropdown" ? (
          <input
            value={newOptionsText}
            onChange={(event) => setNewOptionsText(event.target.value)}
            onBlur={() =>
              setNewOptionsText((current) => optionsToCommaSeparated(parseDropdownOptions(current)))
            }
            placeholder="Options (comma-separated), e.g. Blonde, Medium, Dark"
            className="h-9 w-full rounded-lg border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-400"
          />
        ) : null}
      </div>
      <div className="mt-5 flex justify-end gap-2 border-t border-zinc-100 pt-4"><button type="button" onClick={onClose} className="h-10 rounded-lg border border-zinc-200 px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50">Cancel</button><button type="button" disabled={busy || fields.some((field) => !field.label.trim())} onClick={() => { setBusy(true); const definitions = fieldsWithParsedOptionDrafts(fields, optionsDraftById); void onSave(definitions).finally(() => setBusy(false)); }} className="h-10 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50">{busy ? "Saving…" : "Save fields"}</button></div>
    </section>
  );
}
