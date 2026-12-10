"use client";

import { Minus, Plus, Scissors } from "lucide-react";
import { useMemo, useState } from "react";

import {
  InventoryScrapsBadge,
} from "@/components/inventory/inventory-quantity-badges";
import { inventoryColorHexForPicker } from "@/lib/inventory/color-hex";
import { deductWipSupplyFromStash } from "@/lib/supabase/queries/wip-supplies";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  InventoryCollection,
  InventoryItem,
  InventoryItemInput,
} from "@/lib/supabase/types/inventory";
import type {
  WipProjectSupply,
  WipProjectSupplyInput,
} from "@/lib/supabase/types/wip-bench";

export type WipLinkedSuppliesValue = WipProjectSupplyInput & {
  id?: string;
  deducted_from_inventory?: boolean;
};

type WipLinkedSuppliesProps = {
  supabase: SupabaseClient;
  supplies: WipLinkedSuppliesValue[];
  onSuppliesChange: (next: WipLinkedSuppliesValue[]) => void;
  inventoryCollections: InventoryCollection[];
  inventoryItems: InventoryItem[];
  onInventoryItemsChange: (next: InventoryItem[]) => void;
  onAddInventoryItem?: (input: InventoryItemInput) => Promise<InventoryItem>;
  readOnly?: boolean;
  compact?: boolean;
};

function supplyKey(entry: WipLinkedSuppliesValue) {
  return entry.id ?? entry.inventory_item_id;
}

export function WipLinkedSupplies({
  supabase,
  supplies,
  onSuppliesChange,
  inventoryCollections,
  inventoryItems,
  onInventoryItemsChange,
  onAddInventoryItem,
  readOnly = false,
  compact = false,
}: WipLinkedSuppliesProps) {
  const [search, setSearch] = useState("");
  const [deductingId, setDeductingId] = useState<string | null>(null);
  const [scrapChoice, setScrapChoice] = useState<Record<string, boolean>>({});
  const [scrapNotes, setScrapNotes] = useState<Record<string, string>>({});

  const query = search.trim().toLowerCase();
  const visibleItems = useMemo(
    () =>
      inventoryItems.filter((item) => {
        if (!query) return true;
        const collectionName =
          inventoryCollections.find((entry) => entry.id === item.collection_id)?.title ?? "";
        return [item.name, item.status, collectionName]
          .some((value) => value.toLocaleLowerCase().includes(query));
      }),
    [inventoryCollections, inventoryItems, query],
  );

  function updateSupply(
    inventoryItemId: string,
    patch: Partial<WipLinkedSuppliesValue>,
  ) {
    const exists = supplies.find((entry) => entry.inventory_item_id === inventoryItemId);
    if (!exists) return;
    onSuppliesChange(
      supplies.map((entry) =>
        entry.inventory_item_id === inventoryItemId ? { ...entry, ...patch } : entry,
      ),
    );
  }

  function toggleLink(item: InventoryItem, checked: boolean) {
    if (readOnly) return;
    if (checked) {
      onSuppliesChange([
        ...supplies,
        {
          inventory_item_id: item.id,
          quantity_used: 1,
          deducted_from_inventory: false,
        },
      ]);
      return;
    }
    onSuppliesChange(
      supplies.filter((entry) => entry.inventory_item_id !== item.id),
    );
  }

  async function deduct(entry: WipProjectSupply & { inventory_item_id: string }) {
    if (!entry.id || entry.deducted_from_inventory) return;
    setDeductingId(entry.id);
    try {
      const keepScraps = scrapChoice[entry.id] ?? false;
      const result = await deductWipSupplyFromStash(supabase, entry.id, {
        keepScraps,
        scrapNote: scrapNotes[entry.id] ?? null,
      });
      if (result.error || !result.data) throw result.error;
      onSuppliesChange(
        supplies.map((row) =>
          row.inventory_item_id === entry.inventory_item_id
            ? { ...row, ...result.data }
            : row,
        ),
      );
      const item = inventoryItems.find((row) => row.id === entry.inventory_item_id);
      if (item) {
        const nextQty = Math.max(0, item.quantity - entry.quantity_used);
        onInventoryItemsChange(
          inventoryItems.map((row) =>
            row.id === item.id
              ? {
                  ...row,
                  quantity: nextQty,
                  has_scraps: keepScraps ? true : row.has_scraps,
                  scrap_note: keepScraps
                    ? scrapNotes[entry.id]?.trim() || row.scrap_note
                    : row.scrap_note,
                }
              : row,
          ),
        );
      }
    } finally {
      setDeductingId(null);
    }
  }

  const linkedRows = supplies
    .map((supply) => {
      const item = inventoryItems.find((entry) => entry.id === supply.inventory_item_id);
      return item ? { supply, item } : null;
    })
    .filter(Boolean) as { supply: WipLinkedSuppliesValue; item: InventoryItem }[];

  return (
    <section className={compact ? "space-y-2" : "space-y-3"}>
      <div>
        <h3 className="text-xs font-medium text-zinc-700">Linked supplies</h3>
        <p className="mt-0.5 text-[11px] text-zinc-500">
          Track yarn, fabric, and notions from Inventory — deduct when you use them.
        </p>
      </div>

      {linkedRows.length ? (
        <ul className="space-y-2">
          {linkedRows.map(({ supply, item }) => {
            const collectionName =
              inventoryCollections.find((entry) => entry.id === item.collection_id)?.title ??
              "Inventory";
            const swatch = item.color_hex
              ? inventoryColorHexForPicker(item.color_hex)
              : null;
            return (
              <li
                key={supplyKey(supply)}
                className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-3"
              >
                <div className="flex items-start gap-2.5">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt=""
                      className="size-10 shrink-0 rounded-lg border border-zinc-200 object-cover"
                    />
                  ) : swatch ? (
                    <span
                      className="size-10 shrink-0 rounded-lg border border-zinc-200"
                      style={{ backgroundColor: swatch }}
                    />
                  ) : (
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-400">
                      <Scissors className="size-4" aria-hidden />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-zinc-900">{item.name}</p>
                    <p className="truncate text-[10px] text-zinc-500">{collectionName}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <InventoryScrapsBadge item={item} />
                      {item.status === "wishlist" ? (
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[9px] font-medium text-amber-800">
                          Wishlist
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-zinc-600">
                  {!readOnly ? (
                    <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-white">
                      <button
                        type="button"
                        onClick={() =>
                          updateSupply(item.id, {
                            quantity_used: Math.max(1, (supply.quantity_used || 1) - 1),
                          })
                        }
                        className="inline-flex size-7 items-center justify-center text-zinc-500 hover:bg-zinc-50"
                        aria-label="Decrease quantity used"
                      >
                        <Minus className="size-3" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        value={supply.quantity_used || 1}
                        onChange={(event) =>
                          updateSupply(item.id, {
                            quantity_used: Math.max(1, Number(event.target.value) || 1),
                          })
                        }
                        className="w-10 border-x border-zinc-200 bg-transparent py-1 text-center text-xs tabular-nums outline-none"
                        aria-label="Quantity used"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateSupply(item.id, {
                            quantity_used: (supply.quantity_used || 1) + 1,
                          })
                        }
                        className="inline-flex size-7 items-center justify-center text-zinc-500 hover:bg-zinc-50"
                        aria-label="Increase quantity used"
                      >
                        <Plus className="size-3" />
                      </button>
                    </div>
                  ) : (
                    <span className="font-medium tabular-nums">
                      {supply.quantity_used || 1} used
                    </span>
                  )}
                  <span className="text-zinc-400">·</span>
                  <span className="font-medium tabular-nums text-zinc-700">
                    {item.quantity} in stash
                  </span>
                </div>

                {!readOnly && supply.id && item.status === "owned" ? (
                  <div className="mt-2 flex flex-col gap-2 border-t border-zinc-200/80 pt-2">
                    {supply.deducted_from_inventory ? (
                      <p className="text-[10px] font-medium text-emerald-700">
                        Deducted from stash
                      </p>
                    ) : (
                      <>
                        <label className="inline-flex items-center gap-2 text-[10px] text-zinc-600">
                          <input
                            type="checkbox"
                            checked={scrapChoice[supply.id] ?? false}
                            onChange={(event) =>
                              setScrapChoice((current) => ({
                                ...current,
                                [supply.id!]: event.target.checked,
                              }))
                            }
                            className="size-3.5 accent-amber-700"
                          />
                          Keep leftover scraps
                        </label>
                        {scrapChoice[supply.id] ? (
                          <input
                            value={scrapNotes[supply.id] ?? item.scrap_note ?? ""}
                            onChange={(event) =>
                              setScrapNotes((current) => ({
                                ...current,
                                [supply.id!]: event.target.value,
                              }))
                            }
                            placeholder="~40g cake"
                            className="h-8 w-full rounded-lg border border-zinc-200 bg-white px-2 text-[11px] outline-none focus:border-zinc-400"
                          />
                        ) : null}
                        <button
                          type="button"
                          disabled={deductingId === supply.id}
                          onClick={() => void deduct(supply as WipProjectSupply & { inventory_item_id: string })}
                          className="w-fit rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[10px] font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
                        >
                          {deductingId === supply.id ? "Deducting…" : "Deduct from stash"}
                        </button>
                      </>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-xl bg-zinc-50 px-3 py-2.5 text-xs text-zinc-500">
          No supplies linked yet.
        </p>
      )}

      {!readOnly && inventoryCollections.length ? (
        <>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search inventory…"
            aria-label="Search inventory supplies"
            className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-xs outline-none focus:border-zinc-400"
          />
          <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-zinc-200 p-1.5">
            {visibleItems.map((item) => {
              const checked = supplies.some((entry) => entry.inventory_item_id === item.id);
              const collectionName =
                inventoryCollections.find((entry) => entry.id === item.collection_id)?.title ??
                "Inventory";
              return (
                <label
                  key={item.id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 hover:bg-zinc-50"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(event) => toggleLink(item, event.target.checked)}
                    className="size-4 shrink-0 accent-zinc-900"
                  />
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt=""
                      className="size-8 shrink-0 rounded-md object-cover"
                    />
                  ) : item.color_hex ? (
                    <span
                      className="size-8 shrink-0 rounded-md border border-zinc-200"
                      style={{ backgroundColor: inventoryColorHexForPicker(item.color_hex) }}
                    />
                  ) : null}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-zinc-800">
                      {item.name}
                    </span>
                    <span className="block truncate text-[10px] text-zinc-500">
                      {collectionName} · {item.quantity} in stash
                    </span>
                  </span>
                  <InventoryScrapsBadge item={item} />
                </label>
              );
            })}
          </div>
        </>
      ) : null}

      {!readOnly && onAddInventoryItem ? (
        <p className="text-[10px] text-zinc-500">
          Need a new stash item? Use Inventory or quick-add from the WIP modal.
        </p>
      ) : null}
    </section>
  );
}