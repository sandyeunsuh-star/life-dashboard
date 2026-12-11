import { ArrowDownUp } from "lucide-react";

import {
  INVENTORY_ITEM_SORT_OPTIONS,
  type InventoryItemSort,
} from "@/lib/inventory/sort-inventory-items";

export function InventoryItemsSortSelect({
  value,
  onChange,
}: {
  value: InventoryItemSort;
  onChange: (next: InventoryItemSort) => void;
}) {
  return (
    <label className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white pl-2.5 pr-1 py-0.5 text-xs font-medium text-zinc-700">
      <ArrowDownUp className="size-3.5 shrink-0 text-zinc-400" aria-hidden />
      <span className="sr-only">Sort items</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as InventoryItemSort)}
        className="max-w-[11rem] cursor-pointer appearance-none border-0 bg-transparent py-1 pr-6 text-xs font-medium text-zinc-700 outline-none focus:ring-0 sm:max-w-none"
        aria-label="Sort items"
      >
        {INVENTORY_ITEM_SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}