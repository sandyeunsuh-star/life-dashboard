"use client";

import { Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import { saveInventoryItem } from "@/lib/supabase/queries/inventory";
import type {
  InventoryCollection,
  InventoryItem,
  InventoryItemInput,
} from "@/lib/supabase/types/inventory";
import {
  fetchPatternRewardLinks,
  type PatternRewardLink,
} from "@/lib/supabase/queries/tidy-reward-bridge";

import {
  emptySewingFilters,
  filterSewingPatterns,
} from "@/lib/sewing/filter-patterns";
import {
  sewingGridClass,
  useSewingGridDensity,
} from "@/lib/sewing/grid-density";
import type { SewingPatternRow } from "@/lib/supabase/types/sewing-pattern";

import { SewingFilterBar } from "./sewing-filter-bar";
import { SewingPatternCard } from "./sewing-pattern-card";
import { SewingPatternModal } from "./sewing-pattern-modal";
import {
  SewingSectionTabs,
  type SewingSection,
} from "./sewing-section-tabs";

type SewingCornerDashboardProps = {
  initialPatterns: SewingPatternRow[];
  designerSuggestions: string[];
  initialInventoryCollections: InventoryCollection[];
  initialInventoryItems: InventoryItem[];
};

export function SewingCornerDashboard({
  initialPatterns,
  designerSuggestions: initialDesigners,
  initialInventoryCollections,
  initialInventoryItems,
}: SewingCornerDashboardProps) {
  const [patterns, setPatterns] = useState(initialPatterns);
  const [designerSuggestions, setDesignerSuggestions] =
    useState(initialDesigners);
  const [section, setSection] = useState<SewingSection>("library");
  const [filters, setFilters] = useState(emptySewingFilters);
  const [columns, setColumns] = useSewingGridDensity();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SewingPatternRow | null>(null);
  const [rewardLinks, setRewardLinks] = useState<
    Record<string, PatternRewardLink>
  >({});
  const [inventoryCollections] = useState(initialInventoryCollections);
  const [inventoryItems, setInventoryItems] = useState(initialInventoryItems);
  const supabase = createBrowserClientInstance();

  const wishlistPatterns = useMemo(
    () => patterns.filter((p) => p.is_wishlist),
    [patterns],
  );

  useEffect(() => {
    if (section !== "wishlist" || wishlistPatterns.length === 0) {
      setRewardLinks({});
      return;
    }
    const ids = wishlistPatterns.map((p) => p.id);
    const supabase = createBrowserClientInstance();
    void fetchPatternRewardLinks(supabase, [], ids).then(({ sewing }) => {
      setRewardLinks(sewing);
    });
  }, [section, wishlistPatterns]);

  const libraryPatterns = useMemo(
    () => patterns.filter((p) => !p.is_wishlist),
    [patterns],
  );
  const scoped = section === "wishlist" ? wishlistPatterns : libraryPatterns;

  const filtered = useMemo(
    () =>
      filterSewingPatterns(scoped, filters, {
        applyStatusFilter: section === "library",
      }),
    [scoped, filters, section],
  );

  function openAdd() {
    setEditing(null);
    setModalOpen(true);
  }

  function openEdit(pattern: SewingPatternRow) {
    setEditing(pattern);
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditing(null);
  }

  function handleSaved(row: SewingPatternRow) {
    setPatterns((prev) => {
      const idx = prev.findIndex((p) => p.id === row.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = row;
        return next;
      }
      return [row, ...prev];
    });
  }

  function onSavedWithDesigners(row: SewingPatternRow) {
    const d = row.designer?.trim();
    if (d && !designerSuggestions.includes(d)) {
      setDesignerSuggestions((prev) =>
        [...prev, d].sort((a, b) => a.localeCompare(b)),
      );
    }
    handleSaved(row);
    closeModal();
  }

  const addLabel =
    section === "wishlist" ? "Add to Wishlist" : "Add Pattern";

  return (
    <>
      <section className="w-full">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
              Sewing Corner
            </h1>
            <p className="mt-1 text-sm text-zinc-600">
              Patterns, instructions, and fabric notes in one place.
            </p>
          </div>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800"
          >
            <Plus className="size-4" aria-hidden />
            {addLabel}
          </button>
        </div>

        <SewingFilterBar
          filters={filters}
          filteredCount={filtered.length}
          totalCount={scoped.length}
          columns={columns}
          showStatusFilter={section === "library"}
          onColumnsChange={setColumns}
          onChange={setFilters}
          sectionTabs={
            <SewingSectionTabs
              active={section}
              libraryCount={libraryPatterns.length}
              wishlistCount={wishlistPatterns.length}
              onChange={(next) => {
                setSection(next);
                if (next === "wishlist") {
                  setFilters((f) => ({ ...f, status: "All" }));
                }
              }}
            />
          }
        />

        {filtered.length === 0 ? (
          <p className="mt-8 text-center text-sm text-zinc-500">
            {scoped.length === 0
              ? section === "wishlist"
                ? "Save patterns you want to sew later."
                : "Add your first pattern to get started."
              : "No patterns match your filters."}
          </p>
        ) : (
          <div className={`mt-6 ${sewingGridClass(columns)}`}>
            {filtered.map((pattern) => (
              <SewingPatternCard
                key={pattern.id}
                pattern={pattern}
                wishlistView={section === "wishlist"}
                rewardLink={rewardLinks[pattern.id] ?? null}
                onRewardLinkChange={(patternId, link) => {
                  setRewardLinks((prev) => {
                    const next = { ...prev };
                    if (link) next[patternId] = link;
                    else delete next[patternId];
                    return next;
                  });
                }}
                onOpen={openEdit}
                onUpdated={handleSaved}
              />
            ))}
          </div>
        )}
      </section>

      <SewingPatternModal
        open={modalOpen}
        pattern={editing}
        defaultIsWishlist={section === "wishlist"}
        designerSuggestions={designerSuggestions}
        inventoryCollections={inventoryCollections}
        inventoryItems={inventoryItems}
        onInventoryItemsChange={setInventoryItems}
        onAddInventoryItem={async (input: InventoryItemInput) => {
          const result = await saveInventoryItem(supabase, input);
          if (result.error || !result.data) {
            throw result.error ?? new Error("Could not add inventory item.");
          }
          setInventoryItems((current) => [...current, result.data!]);
          return result.data;
        }}
        onClose={closeModal}
        onSaved={onSavedWithDesigners}
        onDeleted={(id) => {
          setPatterns((prev) => prev.filter((p) => p.id !== id));
          closeModal();
        }}
      />
    </>
  );
}