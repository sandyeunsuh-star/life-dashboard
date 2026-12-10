import type { InventoryItem } from "@/lib/supabase/types/inventory";

export function InventoryQuantityPill({ item }: { item: Pick<InventoryItem, "status" | "quantity"> }) {
  if (item.status === "wishlist") return null;
  return (
    <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-700">
      ×{item.quantity}
    </span>
  );
}

export function InventoryScrapsBadge({
  item,
}: {
  item: Pick<InventoryItem, "status" | "quantity" | "has_scraps" | "scrap_note">;
}) {
  if (item.status === "wishlist" || !item.has_scraps) return null;
  const label = item.quantity === 0 ? "Scraps only" : "Scraps";
  return (
    <span
      title={item.scrap_note ?? undefined}
      className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900"
    >
      {label}
    </span>
  );
}