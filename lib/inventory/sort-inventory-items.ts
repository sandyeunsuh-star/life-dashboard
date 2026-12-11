import type { InventoryItem } from "@/lib/supabase/types/inventory";

export type InventoryItemSort =
  | "recently_added"
  | "name_asc"
  | "name_desc"
  | "purchase_date_desc"
  | "purchase_date_asc";

export const INVENTORY_ITEM_SORT_OPTIONS: {
  value: InventoryItemSort;
  label: string;
}[] = [
  { value: "recently_added", label: "Recently Added" },
  { value: "name_asc", label: "Name (A → Z)" },
  { value: "name_desc", label: "Name (Z → A)" },
  { value: "purchase_date_desc", label: "Purchase Date (Newest First)" },
  { value: "purchase_date_asc", label: "Purchase Date (Oldest First)" },
];

function comparePurchaseDate(
  left: string | null | undefined,
  right: string | null | undefined,
  direction: "asc" | "desc",
): number {
  const a = left?.trim() || null;
  const b = right?.trim() || null;
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  const cmp = a.localeCompare(b);
  return direction === "asc" ? cmp : -cmp;
}

export function sortInventoryItems(
  items: InventoryItem[],
  sort: InventoryItemSort,
): InventoryItem[] {
  const copy = [...items];
  switch (sort) {
    case "name_asc":
      return copy.sort((a, b) => a.name.localeCompare(b.name));
    case "name_desc":
      return copy.sort((a, b) => b.name.localeCompare(a.name));
    case "purchase_date_asc":
      return copy.sort((a, b) =>
        comparePurchaseDate(a.purchase_date, b.purchase_date, "asc"),
      );
    case "purchase_date_desc":
      return copy.sort((a, b) =>
        comparePurchaseDate(a.purchase_date, b.purchase_date, "desc"),
      );
  }
  return copy.sort((a, b) => b.created_at.localeCompare(a.created_at));
}