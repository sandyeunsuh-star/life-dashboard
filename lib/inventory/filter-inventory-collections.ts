import type {
  InventoryCollection,
  InventoryItem,
} from "@/lib/supabase/types/inventory";

export type InventoryCollectionSort =
  | "name"
  | "most_items"
  | "recently_updated";

export type InventoryCollectionFilterState = {
  search: string;
  hasOwned: boolean;
  hasWishlist: boolean;
  hasScraps: boolean;
  emptyOnly: boolean;
  sort: InventoryCollectionSort;
};

export const emptyInventoryCollectionFilters: InventoryCollectionFilterState = {
  search: "",
  hasOwned: false,
  hasWishlist: false,
  hasScraps: false,
  emptyOnly: false,
  sort: "recently_updated",
};

export type InventoryCollectionStats = {
  total: number;
  owned: number;
  wishlist: number;
  hasScraps: boolean;
};

export function inventoryStatsByCollection(
  items: InventoryItem[],
): Map<string, InventoryCollectionStats> {
  const map = new Map<string, InventoryCollectionStats>();
  for (const item of items) {
    const current = map.get(item.collection_id) ?? {
      total: 0,
      owned: 0,
      wishlist: 0,
      hasScraps: false,
    };
    current.total += 1;
    if (item.status === "owned") current.owned += 1;
    if (item.status === "wishlist") current.wishlist += 1;
    if (item.has_scraps) current.hasScraps = true;
    map.set(item.collection_id, current);
  }
  return map;
}

function matchesFacetFilters(
  stats: InventoryCollectionStats,
  filters: InventoryCollectionFilterState,
): boolean {
  const facetActive =
    filters.hasOwned ||
    filters.hasWishlist ||
    filters.hasScraps ||
    filters.emptyOnly;
  if (!facetActive) return true;

  const matches: boolean[] = [];
  if (filters.hasOwned) matches.push(stats.owned > 0);
  if (filters.hasWishlist) matches.push(stats.wishlist > 0);
  if (filters.hasScraps) matches.push(stats.hasScraps);
  if (filters.emptyOnly) matches.push(stats.total === 0);
  return matches.some(Boolean);
}

function collectionSearchHaystack(
  collection: InventoryCollection,
  items: InventoryItem[],
): string {
  const collectionItems = items.filter((item) => item.collection_id === collection.id);
  return [
    collection.title,
    collection.subtitle ?? "",
    collection.description ?? "",
    ...collection.custom_field_defs.map((field) => field.label),
    ...collectionItems.flatMap((item) => [
      item.name,
      item.status,
      item.notes ?? "",
      ...item.tags,
      ...Object.values(item.custom_fields),
    ]),
  ]
    .join(" ")
    .toLowerCase();
}

export function filterInventoryCollections(
  collections: InventoryCollection[],
  items: InventoryItem[],
  filters: InventoryCollectionFilterState,
): InventoryCollection[] {
  const statsMap = inventoryStatsByCollection(items);
  const query = filters.search.trim().toLowerCase();

  const filtered = collections.filter((collection) => {
    const stats = statsMap.get(collection.id) ?? {
      total: 0,
      owned: 0,
      wishlist: 0,
      hasScraps: false,
    };
    if (!matchesFacetFilters(stats, filters)) return false;
    if (!query) return true;
    return collectionSearchHaystack(collection, items).includes(query);
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    const aStats = statsMap.get(a.id) ?? { total: 0 };
    const bStats = statsMap.get(b.id) ?? { total: 0 };
    switch (filters.sort) {
      case "name":
        return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
      case "most_items":
        return bStats.total - aStats.total || a.title.localeCompare(b.title);
      case "recently_updated":
      default:
        return b.updated_at.localeCompare(a.updated_at);
    }
  });

  return sorted;
}

export function countActiveInventoryCollectionFilterFields(
  filters: InventoryCollectionFilterState,
): number {
  let count = 0;
  if (filters.hasOwned) count += 1;
  if (filters.hasWishlist) count += 1;
  if (filters.hasScraps) count += 1;
  if (filters.emptyOnly) count += 1;
  if (filters.sort !== emptyInventoryCollectionFilters.sort) count += 1;
  return count;
}

export function hasActiveInventoryCollectionFilters(
  filters: InventoryCollectionFilterState,
): boolean {
  return (
    filters.search.trim().length > 0 ||
    countActiveInventoryCollectionFilterFields(filters) > 0
  );
}