import { formatInventoryPurchaseDate } from "@/lib/inventory/purchase-date";

export function InventoryPurchaseDateBadge({
  purchaseDate,
}: {
  purchaseDate: string | null | undefined;
}) {
  const label = formatInventoryPurchaseDate(purchaseDate);
  if (!label) return null;
  return (
    <span className="rounded-md border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-[10px] font-medium text-zinc-500">
      {label}
    </span>
  );
}