"use client";

import { Filter, Search, X } from "lucide-react";
import { useState } from "react";

import {
  countActiveInventoryCollectionFilterFields,
  hasActiveInventoryCollectionFilters,
  type InventoryCollectionFilterState,
} from "@/lib/inventory/filter-inventory-collections";
import { formInputMdClass, formLabelClass } from "@/lib/ui/form-styles";
import type { ViewLayout } from "@/lib/ui/view-layout";
import { ViewLayoutToggle } from "@/lib/ui/view-layout-toggle";

type InventoryCollectionsFilterBarProps = {
  filters: InventoryCollectionFilterState;
  filteredCount: number;
  totalCount: number;
  viewLayout: ViewLayout;
  onViewLayoutChange: (next: ViewLayout) => void;
  onChange: (next: InventoryCollectionFilterState) => void;
  onClear: () => void;
};

export function InventoryCollectionsFilterBar({
  filters,
  filteredCount,
  totalCount,
  viewLayout,
  onViewLayoutChange,
  onChange,
  onClear,
}: InventoryCollectionsFilterBarProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeCount = countActiveInventoryCollectionFilterFields(filters);
  const filtersActive = hasActiveInventoryCollectionFilters(filters);

  if (totalCount === 0) {
    return null;
  }

  return (
    <section className="mb-6">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[200px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
            aria-hidden
          />
          <input
            id="inventory-collection-search"
            type="search"
            value={filters.search}
            onChange={(event) =>
              onChange({ ...filters, search: event.target.value })
            }
            placeholder="Search collections and items"
            className={`${formInputMdClass} pl-9`}
          />
        </label>

        <button
          type="button"
          onClick={() => setFiltersOpen((open) => !open)}
          className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium text-zinc-900 transition ${
            filtersOpen || activeCount > 0
              ? "border-zinc-900 bg-zinc-50"
              : "border-zinc-300 bg-white hover:bg-zinc-50"
          }`}
          aria-expanded={filtersOpen}
        >
          <Filter className="size-4" aria-hidden />
          Filters
          {activeCount > 0 ? (
            <span className="rounded-full bg-zinc-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
              {activeCount}
            </span>
          ) : null}
        </button>

        <ViewLayoutToggle
          value={viewLayout}
          onChange={onViewLayoutChange}
          ariaLabel="Inventory collections view layout"
        />

        <span className="w-full text-xs font-medium text-zinc-900 sm:ml-auto sm:w-auto">
          {filteredCount} of {totalCount}{" "}
          {totalCount === 1 ? "collection" : "collections"}
        </span>
      </div>

      {filtersActive ? (
        <button
          type="button"
          onClick={onClear}
          className="mt-2 text-sm font-medium text-zinc-900 underline"
        >
          Clear filters
        </button>
      ) : null}

      {filtersOpen ? (
        <div className="mt-3 overflow-hidden rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
          <fieldset className="space-y-2">
            <legend className={formLabelClass}>Show collections with</legend>
            {(
              [
                ["hasOwned", "Owned items"],
                ["hasWishlist", "Wishlist items"],
                ["hasScraps", "Scraps"],
                ["emptyOnly", "No items (empty)"],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center gap-2 text-sm text-zinc-800"
              >
                <input
                  type="checkbox"
                  checked={filters[key]}
                  onChange={(event) =>
                    onChange({ ...filters, [key]: event.target.checked })
                  }
                  className="size-4 rounded border-zinc-300"
                />
                {label}
              </label>
            ))}
          </fieldset>

          <div className="mt-4 flex flex-col gap-1.5">
            <label htmlFor="inventory-collection-sort" className={formLabelClass}>
              Sort by
            </label>
            <select
              id="inventory-collection-sort"
              value={filters.sort}
              onChange={(event) =>
                onChange({
                  ...filters,
                  sort: event.target.value as InventoryCollectionFilterState["sort"],
                })
              }
              className={formInputMdClass}
            >
              <option value="name">Name</option>
              <option value="most_items">Most items</option>
              <option value="recently_updated">Recently updated</option>
            </select>
          </div>

          {filtersActive ? (
            <button
              type="button"
              onClick={() => onClear()}
              className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-50"
            >
              <X className="size-4" aria-hidden />
              Clear filters
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}