"use client";

import { Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { HomeLabModal } from "@/app/home-lab/home-lab-modal";
import { TidyIconBadge } from "@/app/tidy-guild/tidy-icon-picker";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { deleteHomeLabItem, upsertHomeLabItem } from "@/lib/supabase/queries/home-lab";
import type { HomeLabCategory, HomeLabFriction, HomeLabItem, HomeLabStatus } from "@/lib/supabase/types/home-lab";
import type { TidyCategory } from "@/lib/supabase/types/tidy-category";

const CATEGORIES: ("All" | HomeLabCategory)[] = ["All", "Home & Maintenance", "Organization", "Tech / Gear", "Pet Care", "Routines"];
const FRICTIONS: ("All" | HomeLabFriction)[] = ["All", "High", "Medium", "Low"];

const COLUMNS: { status: HomeLabStatus; title: string; subtitle: string }[] = [
  { status: "open", title: "Open Issues", subtitle: "Friction points & ideas" },
  { status: "testing", title: "Testing Fix", subtitle: "Active experiments & repairs" },
  { status: "solved", title: "Solved Playbook", subtitle: "Proven fixes & completed builds" },
];

function frictionClass(level: HomeLabFriction) {
  if (level === "High") return "border-rose-200 bg-rose-50 text-rose-800";
  if (level === "Medium") return "border-zinc-200 bg-zinc-100 text-zinc-700";
  return "border-slate-200 bg-slate-50 text-slate-700";
}

function cardPhoto(item: HomeLabItem) {
  const showingAfter = item.status === "solved" && Boolean(item.after_image_url);
  const imageUrl = showingAfter
    ? item.after_image_url
    : item.image_url;
  return imageUrl ? { imageUrl, showingAfter } : null;
}

export function HomeLabDashboard({ initialItems, initialCategories }: { initialItems: HomeLabItem[]; initialCategories: TidyCategory[] }) {
  const supabase = createBrowserClientInstance();
  const [items, setItems] = useState(initialItems);
  const [categories, setCategories] = useState(initialCategories);
  const [modalItem, setModalItem] = useState<HomeLabItem | null | "new">(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"All" | HomeLabCategory>("All");
  const [friction, setFriction] = useState<"All" | HomeLabFriction>("All");
  const [toast, setToast] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (friction !== "All" && item.friction_level !== friction) return false;
      if (!query) return true;
      return [item.title, item.pain_points, item.hypothesis, item.supplies, item.solution_notes]
        .some((value) => value?.toLowerCase().includes(query));
    });
  }, [items, search, category, friction]);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 4200);
  }

  async function moveItem(item: HomeLabItem, status: HomeLabStatus) {
    if (item.status === status) return;
    const { data, awarded, error } = await upsertHomeLabItem(supabase, {
      id: item.id,
      title: item.title,
      category: item.category,
      tidy_category_id: item.tidy_category_id,
      friction_level: item.friction_level,
      status,
      reward_points: item.reward_points,
      pain_points: item.pain_points,
      hypothesis: item.hypothesis,
      supplies: item.supplies,
      solution_notes: item.solution_notes,
      image_url: item.image_url,
      after_image_url: item.after_image_url,
    });
    if (error || !data) {
      showToast(formatSupabaseError(error) || "Could not move item");
      return;
    }
    setItems((current) => current.map((entry) => entry.id === data.id ? data : entry));
    if (awarded > 0) showToast(`Solved! +${awarded} Tidy Guild pts`);
  }

  async function removeItem(item: HomeLabItem) {
    const { error } = await deleteHomeLabItem(supabase, item);
    if (error) {
      showToast(formatSupabaseError(error));
      return;
    }
    setItems((current) => current.filter((entry) => entry.id !== item.id));
    setModalItem(null);
  }

  return (
    <>
      <main className="mx-auto w-full max-w-full overflow-x-hidden px-3 py-6 pb-28 sm:max-w-6xl sm:px-6 sm:py-10">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Home Lab</h1>
            <p className="mt-1 text-sm text-zinc-600">Household friction, tech tinkering &amp; systems R&amp;D</p>
          </div>
          <button type="button" onClick={() => setModalItem("new")} className="inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800"><Plus className="size-4" /> New Issue / Experiment</button>
        </header>

        <div className="mb-5 flex flex-col gap-3">
          <label className="relative block max-w-xl"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search Home Lab" className="h-10 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 outline-none focus:border-zinc-400" /></label>
          <div className="flex flex-wrap items-center gap-2">
            {CATEGORIES.map((value) => <button key={value} type="button" onClick={() => setCategory(value)} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${category === value ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"}`}>{value}</button>)}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {FRICTIONS.map((value) => <button key={value} type="button" onClick={() => setFriction(value)} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${friction === value ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"}`}>{value}</button>)}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {COLUMNS.map((column) => {
            const columnItems = filtered.filter((item) => item.status === column.status);
            return (
              <section
                key={column.status}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = dragId || e.dataTransfer.getData("text/home-lab-id");
                  const item = items.find((entry) => entry.id === id);
                  if (item) void moveItem(item, column.status);
                  setDragId(null);
                }}
                className="min-w-0 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3"
              >
                <div className="mb-3 flex items-baseline justify-between border-b border-zinc-200 pb-2">
                  <div><h2 className="text-sm font-semibold text-zinc-900">{column.title}</h2><p className="mt-0.5 text-xs text-zinc-500">{column.subtitle}</p></div>
                  <span className="text-[10px] font-medium tabular-nums text-zinc-500">{columnItems.length}</span>
                </div>
                <div className="flex flex-col gap-2.5">
                  {columnItems.map((item) => {
                    const photo = cardPhoto(item);
                    const iconCategory = categories.find((category) => category.id === item.tidy_category_id) ?? categories[0];
                    return (
                      <article
                        key={item.id}
                        draggable
                        onDragStart={(e) => { setDragId(item.id); e.dataTransfer.setData("text/home-lab-id", item.id); e.dataTransfer.effectAllowed = "move"; }}
                        onClick={() => setModalItem(item)}
                        className="cursor-pointer rounded-xl border border-zinc-200 bg-white p-3 shadow-sm transition hover:border-zinc-300"
                      >
                        {photo ? (
                          <div className="relative mb-2.5">
                            <img
                              src={photo.imageUrl}
                              loading="lazy"
                              alt=""
                              className="h-28 w-full rounded-lg border border-zinc-100 bg-zinc-50 object-cover"
                            />
                            {photo.showingAfter ? (
                              <span className="absolute right-2 top-2 rounded-full border border-white/80 bg-white/90 px-2 py-0.5 font-mono text-[9px] font-medium tracking-[0.12em] text-zinc-600">
                                AFTER
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-2">
                            {iconCategory ? <TidyIconBadge iconKey={iconCategory.icon_key} colorToken={iconCategory.color_token} size="sm" /> : null}
                            <h3 className="min-w-0 flex-1 break-words text-sm font-semibold leading-snug text-zinc-900">{item.title}</h3>
                          </div>
                          <span className="shrink-0 rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-700">+{item.reward_points} pts</span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5"><span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-600">{item.category}</span><span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${frictionClass(item.friction_level)}`}>{item.friction_level}</span></div>
                        {(item.status === "solved"
                          ? item.solution_notes
                          : item.status === "open"
                            ? (item.pain_points?.trim() || item.hypothesis)
                            : item.hypothesis) ? (
                          <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-zinc-600">
                            {item.status === "solved"
                              ? item.solution_notes
                              : item.status === "open"
                                ? (item.pain_points?.trim() || item.hypothesis)
                                : item.hypothesis}
                          </p>
                        ) : null}
                        <div className="mt-3 flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                          {item.status === "open" ? <button type="button" onClick={() => void moveItem(item, "testing")} className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50">Start Testing →</button> : null}
                          {item.status === "testing" ? <><button type="button" onClick={() => void moveItem(item, "open")} className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600">← Back</button><button type="button" onClick={() => void moveItem(item, "solved")} className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-white">Mark Solved ✓ (+{item.reward_points})</button></> : null}
                          {item.status === "solved" ? <button type="button" onClick={() => void moveItem(item, "open")} className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700">Reopen</button> : null}
                        </div>
                      </article>
                    );
                  })}
                  {columnItems.length === 0 ? <div className="rounded-xl border border-dashed border-zinc-200 px-3 py-8 text-center text-xs text-zinc-400">Drop an item here</div> : null}
                </div>
              </section>
            );
          })}
        </div>
      </main>

      {modalItem !== null ? (
        <HomeLabModal
          key={modalItem === "new" ? "new" : modalItem.id}
          open
          item={modalItem === "new" ? null : modalItem}
          categories={categories}
          onCategoriesChange={setCategories}
          onClose={() => setModalItem(null)}
          onSaved={(saved, awarded) => {
            setItems((current) => {
              const exists = current.some((entry) => entry.id === saved.id);
              return exists ? current.map((entry) => entry.id === saved.id ? saved : entry) : [saved, ...current];
            });
            if (awarded > 0) showToast(`Solved! +${awarded} Tidy Guild pts`);
          }}
          onDeleted={(item) => void removeItem(item)}
        />
      ) : null}
      {toast ? <div role="status" className="fixed bottom-6 left-1/2 z-[90] max-w-sm -translate-x-1/2 rounded-xl border border-zinc-200 bg-zinc-900 px-4 py-3 text-center text-sm font-medium text-white shadow-lg">{toast}</div> : null}
    </>
  );
}
