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
  emptyKnittingFilters,
  filterKnittingPatterns,
} from "@/lib/knitting/filter-patterns";
import {
  knittingGridClass,
  useKnittingGridDensity,
} from "@/lib/knitting/grid-density";
import type { KnittingPatternRow } from "@/lib/supabase/types/knitting-pattern";

import { KnittingFilterBar } from "./knitting-filter-bar";
import { KnittingPatternCard } from "./knitting-pattern-card";
import { KnittingPatternModal } from "./knitting-pattern-modal";
import {
  KnittingSectionTabs,
  type KnittingSection,
} from "./knitting-section-tabs";

type KnittingCornerDashboardProps = {
  initialPatterns: KnittingPatternRow[];
  designerSuggestions: string[];
  initialInventoryCollections: InventoryCollection[];
  initialInventoryItems: InventoryItem[];
};

export function KnittingCornerDashboard({
  initialPatterns,
  designerSuggestions: initialDesigners,
  initialInventoryCollections,
  initialInventoryItems,
}: KnittingCornerDashboardProps) {
  const [patterns, setPatterns] =
    useState<KnittingPatternRow[]>(initialPatterns);
  const [designerSuggestions, setDesignerSuggestions] =
    useState<string[]>(initialDesigners);
  const [section, setSection] = useState<KnittingSection>("library");
  const [filters, setFilters] = useState(emptyKnittingFilters);
  const [columns, setColumns] = useKnittingGridDensity();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<KnittingPatternRow | null>(null);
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
    void fetchPatternRewardLinks(supabase, ids, []).then(({ knitting }) => {
      setRewardLinks(knitting);
    });
  }, [section, wishlistPatterns]);

  const libraryPatterns = useMemo(
    () => patterns.filter((p) => !p.is_wishlist),
    [patterns],
  );
  const scoped = section === "wishlist" ? wishlistPatterns : libraryPatterns;

  const filtered = useMemo(
    () =>
      filterKnittingPatterns(scoped, filters, {
        applyStatusFilter: section === "library",
      }),
    [scoped, filters, section],
  );

  function openAdd() {
    setEditing(null);
    setModalOpen(true);
  }

  function openEdit(pattern: KnittingPatternRow) {
    setEditing(pattern);
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditing(null);
  }

  function handleSaved(row: KnittingPatternRow) {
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

  function handleDeleted(id: string) {
    setPatterns((prev) => prev.filter((p) => p.id !== id));
    closeModal();
  }

  function onSavedWithDesigners(row: KnittingPatternRow) {
    const d = row.designer?.trim();
    if (d && !designerSuggestions.includes(d)) {
      setDesignerSuggestions((prev) =>
        [...prev, d].sort((a, b) => a.localeCompare(b)),
      );
    }
    handleSaved(row);
    closeModal();
  }

  function handlePatternUpdated(row: KnittingPatternRow) {
    handleSaved(row);
  }

  const addLabel =
    section === "wishlist" ? "Add to Wishlist" : "Add Pattern";

  const emptyCopy =
    scoped.length === 0
      ? section === "wishlist"
        ? "Save patterns you want to knit later."
        : "Add your first pattern to get started."
      : "No patterns match your filters.";

  return (
    <>
      <section className="w-full">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
              Knitting Nook
            </h1>
            <p className="mt-1 text-sm text-zinc-600">
              Patterns, PDFs, and project notes in one place.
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

        <KnittingFilterBar
          filters={filters}
          filteredCount={filtered.length}
          totalCount={scoped.length}
          columns={columns}
          showStatusFilter={section === "library"}
          onColumnsChange={setColumns}
          onChange={setFilters}
          sectionTabs={
            <KnittingSectionTabs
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
          <p className="mt-8 text-center text-sm text-zinc-500">{emptyCopy}</p>
        ) : (
          <div className={`mt-6 ${knittingGridClass(columns)}`}>
            {filtered.map((pattern) => (
              <KnittingPatternCard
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
                onUpdated={handlePatternUpdated}
              />
            ))}
          </div>
        )}
      </section>

      <KnittingPatternModal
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
        onDeleted={handleDeleted}
      />
    </>
  );
}