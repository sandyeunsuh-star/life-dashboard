"use client";

import {
  ImagePlus,
  Link2,
  Plus,
  Scissors,
  Trash2,
  X,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
} from "react";

import type {
  InventoryCollection,
  InventoryItem,
  InventoryItemInput,
  InventoryStatus,
} from "@/lib/supabase/types/inventory";
import type {
  WipProject,
  WipProjectInput,
  WipProjectStatus,
  WipProjectStep,
  WipTutorialLink,
} from "@/lib/supabase/types/wip-bench";
import { toDateString } from "@/lib/weekly/dates";

const today = () => toDateString(new Date());

function emptyInput(status: WipProjectStatus): WipProjectInput {
  return {
    title: "",
    category: "",
    status,
    next_step: "",
    steps: [],
    tutorial_links: [],
    supplies_needed: "",
    notes: "",
    reflection_notes: "",
    image_url: null,
    reference_images: [],
    linked_inventory_ids: [],
    is_featured_in_currents: false,
    finished_at: status === "finished" ? today() : null,
  };
}

function projectInput(project: WipProject): WipProjectInput {
  return {
    title: project.title,
    category: project.category,
    status: project.status,
    next_step: project.next_step,
    steps: project.steps,
    tutorial_links: project.tutorial_links,
    supplies_needed: project.supplies_needed,
    notes: project.notes,
    reflection_notes: project.reflection_notes,
    image_url: project.image_url,
    reference_images: project.reference_images,
    linked_inventory_ids: project.linked_inventory_ids,
    is_featured_in_currents: project.is_featured_in_currents,
    finished_at: project.finished_at,
  };
}

const fieldClass =
  "mt-1.5 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100";
const labelClass = "block text-xs font-medium text-zinc-700";

export function WipProjectModal({
  project,
  preselectedStatus = "active",
  categories,
  inventoryCollections,
  inventoryItems,
  onAddCategory,
  onAddInventoryItem,
  onClose,
  onSave,
}: {
  project: WipProject | null;
  preselectedStatus?: WipProjectStatus;
  categories: string[];
  inventoryCollections: InventoryCollection[];
  inventoryItems: InventoryItem[];
  onAddCategory: (category: string) => string | null;
  onAddInventoryItem: (input: InventoryItemInput) => Promise<InventoryItem>;
  onClose: () => void;
  onSave: (
    input: WipProjectInput,
    imageFile: File | null,
    referenceFiles: File[],
  ) => Promise<void>;
}) {
  const [form, setForm] = useState<WipProjectInput>(() =>
    project ? projectInput(project) : emptyInput(preselectedStatus),
  );
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [referenceFiles, setReferenceFiles] = useState<File[]>([]);
  const previewUrl = useMemo(
    () => (imageFile ? URL.createObjectURL(imageFile) : null),
    [imageFile],
  );
  const referencePreviewUrls = useMemo(
    () => referenceFiles.map((file) => URL.createObjectURL(file)),
    [referenceFiles],
  );
  const [saving, setSaving] = useState(false);
  const [newStep, setNewStep] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [categoryError, setCategoryError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [inventorySearch, setInventorySearch] = useState("");
  const [addingInventoryItem, setAddingInventoryItem] = useState(false);
  const [inventoryName, setInventoryName] = useState("");
  const [inventoryCollectionId, setInventoryCollectionId] = useState(
    inventoryCollections[0]?.id ?? "",
  );
  const [inventoryStatus, setInventoryStatus] = useState<InventoryStatus>("wishlist");
  const [inventoryError, setInventoryError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const categoryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (previewUrl) return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(
    () => () => referencePreviewUrls.forEach((url) => URL.revokeObjectURL(url)),
    [referencePreviewUrls],
  );

  useEffect(() => {
    if (addingCategory) categoryInputRef.current?.focus();
  }, [addingCategory]);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        (event.key.toLowerCase() === "s" || event.key === "Enter")
      ) {
        event.preventDefault();
        event.stopPropagation();
        void submit();
      }
      if (event.key === "Escape" && !saving) onClose();
    }
    window.addEventListener("keydown", handleShortcut, { capture: true });
    return () =>
      window.removeEventListener("keydown", handleShortcut, { capture: true });
    // The form submit handler is intentionally current while the dialog is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, imageFile, saving]);

  function setValue<Key extends keyof WipProjectInput>(
    key: Key,
    value: WipProjectInput[Key],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function setStatus(status: WipProjectStatus) {
    setForm((current) => ({
      ...current,
      status,
      is_featured_in_currents:
        status === "active" ? current.is_featured_in_currents : false,
      finished_at:
        status === "finished"
          ? current.status === "finished" && current.finished_at
            ? current.finished_at
            : today()
          : null,
    }));
  }

  async function addInventorySupply() {
    if (!inventoryName.trim() || !inventoryCollectionId) {
      setInventoryError("Choose a collection and enter an item name.");
      return;
    }
    try {
      const item = await onAddInventoryItem({
        collection_id: inventoryCollectionId,
        name: inventoryName.trim(),
        status: inventoryStatus,
        image_url: null,
        tags: [],
        notes: null,
        custom_fields: {},
      });
      setValue(
        "linked_inventory_ids",
        [...new Set([...form.linked_inventory_ids, item.id])],
      );
      setInventoryName("");
      setInventoryError("");
      setAddingInventoryItem(false);
    } catch (error) {
      setInventoryError(error instanceof Error ? error.message : "Could not add inventory item.");
    }
  }

  function acceptImage(file: File | undefined) {
    if (file?.type.startsWith("image/")) setImageFile(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    acceptImage(event.dataTransfer.files[0]);
  }

  function handlePaste(event: ClipboardEvent<HTMLDivElement>) {
    const file = Array.from(event.clipboardData.items)
      .find((item) => item.type.startsWith("image/"))
      ?.getAsFile();
    if (file) {
      event.preventDefault();
      acceptImage(file);
    }
  }

  function addStep() {
    const text = newStep.trim();
    if (!text) return;
    const step: WipProjectStep = {
      id: crypto.randomUUID(),
      text,
      checked: false,
    };
    setValue("steps", [...form.steps, step]);
    setNewStep("");
  }

  function addLink() {
    const link: WipTutorialLink = {
      id: crypto.randomUUID(),
      label: "",
      url: "",
    };
    setValue("tutorial_links", [...form.tutorial_links, link]);
  }

  function updateLink(id: string, patch: Partial<WipTutorialLink>) {
    setValue(
      "tutorial_links",
      form.tutorial_links.map((link) =>
        link.id === id ? { ...link, ...patch } : link,
      ),
    );
  }

  function addCategory() {
    const category = onAddCategory(categoryDraft);
    if (!category) {
      setCategoryError("Enter a category name.");
      return;
    }
    setValue("category", category);
    setCategoryDraft("");
    setCategoryError("");
    setAddingCategory(false);
  }

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (saving || !form.title.trim() || !form.category.trim()) return;
    setSaving(true);
    try {
      await onSave(form, imageFile, referenceFiles);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-zinc-900/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="wip-project-title"
        onPaste={handlePaste}
        className="flex max-h-[94vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:rounded-2xl"
      >
        <header className="flex shrink-0 items-center justify-between border-b border-zinc-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700">
              <Scissors className="size-4" aria-hidden />
            </span>
            <div>
              <h2 id="wip-project-title" className="text-base font-semibold text-zinc-900">
                {project ? "Edit Project" : form.status === "finished" ? "Log Finished Make" : "New Project"}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">A calm space for making, one step at a time.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex size-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
            aria-label="Close project modal"
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>

        <form onSubmit={submit} className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          <div className="space-y-5">
            <label className={labelClass}>
              Project Title <span className="text-rose-600">*</span>
              <input
                autoFocus
                required
                maxLength={180}
                value={form.title}
                onChange={(event) => setValue("title", event.target.value)}
                placeholder="e.g. Patchwork weekend tote"
                className={fieldClass}
              />
            </label>

            <div>
              <label className={labelClass} htmlFor="wip-category">Category</label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {categories.map((category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setValue("category", category)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                      form.category === category
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                    }`}
                  >
                    {category}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setAddingCategory((open) => !open)}
                  className="inline-flex items-center gap-1 rounded-full border border-dashed border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
                >
                  <Plus className="size-3" aria-hidden /> Add category
                </button>
              </div>
              <input
                id="wip-category"
                value={form.category}
                onChange={(event) => setValue("category", event.target.value)}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
              />
              {addingCategory ? (
                <div className="mt-2 flex gap-2">
                  <input
                    ref={categoryInputRef}
                    value={categoryDraft}
                    onChange={(event) => {
                      setCategoryDraft(event.target.value);
                      setCategoryError("");
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        addCategory();
                      }
                    }}
                    className={`${fieldClass} mt-0`}
                    placeholder="New category name"
                    aria-label="New category name"
                  />
                  <button
                    type="button"
                    onClick={addCategory}
                    className="shrink-0 rounded-xl bg-zinc-900 px-3 text-xs font-medium text-white hover:bg-zinc-700"
                  >
                    Add
                  </button>
                </div>
              ) : null}
              {categoryError ? <p className="mt-1 text-xs text-rose-600">{categoryError}</p> : null}
              {!form.category ? <p className="mt-1.5 text-xs text-zinc-500">Choose or type a category.</p> : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                Stage
                <select
                  value={form.status}
                  onChange={(event) => setStatus(event.target.value as WipProjectStatus)}
                  className={fieldClass}
                >
                  <option value="active">On the Bench</option>
                  <option value="paused">Paused</option>
                  <option value="idea">Ideas</option>
                  <option value="finished">Finished</option>
                </select>
              </label>
              {form.status === "finished" ? (
                <label className={labelClass}>
                  Finished Date
                  <input
                    type="date"
                    required
                    value={form.finished_at ?? today()}
                    onChange={(event) => setValue("finished_at", event.target.value || null)}
                    className={fieldClass}
                  />
                </label>
              ) : null}
            </div>

            {form.status === "active" ? (
              <label className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                <input
                  type="checkbox"
                  checked={form.is_featured_in_currents}
                  onChange={(event) =>
                    setValue("is_featured_in_currents", event.target.checked)
                  }
                  className="mt-0.5 size-4 accent-zinc-900"
                />
                <span>
                  <span className="block text-xs font-medium text-zinc-800">Feature in Currents</span>
                  <span className="mt-0.5 block text-[11px] text-zinc-500">Show this active project in Currents and on Home.</span>
                </span>
              </label>
            ) : null}

            <section>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className={labelClass}>Pattern & Tutorial Links</h3>
                  <p className="mt-0.5 text-[11px] text-zinc-500">Save patterns, videos, and other references.</p>
                </div>
                <button
                  type="button"
                  onClick={addLink}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  <Plus className="size-3.5" aria-hidden /> Add link
                </button>
              </div>
              {form.tutorial_links.length ? (
                <div className="mt-3 space-y-2">
                  {form.tutorial_links.map((link) => (
                    <div key={link.id} className="grid gap-2 rounded-xl border border-zinc-100 bg-zinc-50/60 p-2 sm:grid-cols-[1fr_1.2fr_auto]">
                      <input
                        value={link.label}
                        onChange={(event) => updateLink(link.id, { label: event.target.value })}
                        placeholder="Label (e.g. PDF Pattern)"
                        aria-label="Link label"
                        className="min-w-0 rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-zinc-400"
                      />
                      <input
                        type="url"
                        value={link.url}
                        onChange={(event) => updateLink(link.id, { url: event.target.value })}
                        placeholder="https://..."
                        aria-label="Link URL"
                        className="min-w-0 rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-zinc-400"
                      />
                      <button
                        type="button"
                        onClick={() => setValue("tutorial_links", form.tutorial_links.filter((entry) => entry.id !== link.id))}
                        className="inline-flex size-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white hover:text-rose-600"
                        aria-label="Remove link"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-zinc-400">
                  <Link2 className="size-3.5" aria-hidden /> No links added yet.
                </p>
              )}
            </section>

            <section>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className={labelClass}>Linked Supplies from Inventory</h3>
                  <p className="mt-0.5 text-[11px] text-zinc-500">Attach owned supplies or wishlist items to this project.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddingInventoryItem((open) => !open)}
                  disabled={!inventoryCollections.length}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                >
                  <Plus className="size-3.5" aria-hidden /> Add to Inventory
                </button>
              </div>
              {form.linked_inventory_ids
                .filter((id) => !inventoryItems.some((item) => item.id === id))
                .map((id) => (
                  <div key={id} className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-amber-50 px-2 py-2 text-[10px] text-amber-900">
                    <span>Linked inventory item is unavailable</span>
                    <button
                      type="button"
                      onClick={() =>
                        setValue(
                          "linked_inventory_ids",
                          form.linked_inventory_ids.filter((entry) => entry !== id),
                        )
                      }
                      className="font-medium underline underline-offset-2"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              {inventoryCollections.length ? (
                <>
                  <input
                    value={inventorySearch}
                    onChange={(event) => setInventorySearch(event.target.value)}
                    placeholder="Search inventory supplies..."
                    aria-label="Search inventory supplies"
                    className={`${fieldClass} mt-2`}
                  />
                  <div className="mt-2 max-h-52 space-y-1 overflow-y-auto rounded-xl border border-zinc-200 p-1.5">
                    {inventoryItems
                      .filter((item) => {
                        const collectionName =
                          inventoryCollections.find((entry) => entry.id === item.collection_id)?.title ?? "";
                        const query = inventorySearch.trim().toLocaleLowerCase();
                        return !query || [item.name, item.status, collectionName]
                          .some((value) => value.toLocaleLowerCase().includes(query));
                      })
                      .map((item) => {
                        const collectionName =
                          inventoryCollections.find((entry) => entry.id === item.collection_id)?.title ?? "Inventory";
                        const checked = form.linked_inventory_ids.includes(item.id);
                        return (
                          <label key={item.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-zinc-50">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(event) =>
                                setValue(
                                  "linked_inventory_ids",
                                  event.target.checked
                                    ? [...form.linked_inventory_ids, item.id]
                                    : form.linked_inventory_ids.filter((id) => id !== item.id),
                                )
                              }
                              className="size-4 shrink-0 accent-zinc-900"
                            />
                            {item.image_url ? (
                              <img src={item.image_url} alt="" className="size-9 shrink-0 rounded-lg border border-zinc-200 object-cover" />
                            ) : (
                              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-400"><Scissors className="size-4" aria-hidden /></span>
                            )}
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-medium text-zinc-800">{item.name}</span>
                              <span className="block truncate text-[10px] text-zinc-500">{collectionName}</span>
                            </span>
                            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-medium ${item.status === "owned" ? "border-zinc-200 bg-zinc-100 text-zinc-700" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
                              {item.status === "owned" ? "Owned" : "Wishlist"}
                            </span>
                          </label>
                        );
                      })}
                    {!inventoryItems.length ? (
                      <p className="px-2 py-4 text-center text-xs text-zinc-500">No inventory items yet.</p>
                    ) : null}
                  </div>
                </>
              ) : (
                <p className="mt-2 rounded-xl bg-zinc-50 px-3 py-3 text-xs text-zinc-500">
                  Create an Inventory collection first. <a href="/inventory" className="font-medium text-zinc-800 underline underline-offset-2">Open Inventory</a>
                </p>
              )}
              {addingInventoryItem && inventoryCollections.length ? (
                <div className="mt-2 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                  <input
                    value={inventoryName}
                    onChange={(event) => setInventoryName(event.target.value)}
                    placeholder="New supply name"
                    aria-label="New inventory item name"
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-zinc-400"
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <select value={inventoryCollectionId} onChange={(event) => setInventoryCollectionId(event.target.value)} aria-label="Inventory collection" className="min-w-0 rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs">
                      {inventoryCollections.map((collection) => <option key={collection.id} value={collection.id}>{collection.title}</option>)}
                    </select>
                    <select value={inventoryStatus} onChange={(event) => setInventoryStatus(event.target.value as InventoryStatus)} aria-label="Inventory item status" className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs">
                      <option value="wishlist">Wishlist</option>
                      <option value="owned">Owned</option>
                    </select>
                  </div>
                  {inventoryError ? <p className="text-[11px] text-rose-600">{inventoryError}</p> : null}
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setAddingInventoryItem(false)} className="rounded-lg px-2.5 py-1.5 text-xs text-zinc-600 hover:bg-white">Cancel</button>
                    <button type="button" onClick={() => void addInventorySupply()} className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700">Add and link</button>
                  </div>
                </div>
              ) : null}
            </section>

            <section>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className={labelClass}>Check-off Steps</h3>
                  <p className="mt-0.5 text-[11px] text-zinc-500">Break a big make into manageable steps.</p>
                </div>
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  value={newStep}
                  onChange={(event) => setNewStep(event.target.value)}
                  placeholder="Add a step..."
                  aria-label="Add a project step"
                  className={`${fieldClass} mt-0`}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addStep();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={addStep}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-zinc-200 px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  <Plus className="size-3.5" aria-hidden /> Add
                </button>
              </div>
              {form.steps.length ? (
                <ul className="mt-2 space-y-1">
                  {form.steps.map((step) => (
                    <li key={step.id} className="flex items-center gap-2 rounded-lg px-1 py-1">
                      <input
                        type="checkbox"
                        checked={step.checked}
                        onChange={(event) => setValue("steps", form.steps.map((entry) => entry.id === step.id ? { ...entry, checked: event.target.checked } : entry))}
                        className="size-4 accent-zinc-900"
                        aria-label={`Mark ${step.text} ${step.checked ? "incomplete" : "complete"}`}
                      />
                      <span className={`min-w-0 flex-1 text-xs ${step.checked ? "text-zinc-400 line-through" : "text-zinc-700"}`}>{step.text}</span>
                      <button
                        type="button"
                        onClick={() => setValue("steps", form.steps.filter((entry) => entry.id !== step.id))}
                        className="rounded p-1 text-zinc-400 hover:text-rose-600"
                        aria-label={`Remove ${step.text}`}
                      >
                        <X className="size-3.5" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <label className={`${labelClass} mt-4`}>
                Next Step
                <input
                  value={form.next_step ?? ""}
                  onChange={(event) => setValue("next_step", event.target.value)}
                  placeholder="A simple next action..."
                  className={fieldClass}
                />
              </label>
            </section>

            <label className={labelClass}>
              Supplies Needed
              <textarea
                rows={2}
                value={form.supplies_needed ?? ""}
                onChange={(event) => setValue("supplies_needed", event.target.value)}
                placeholder="Fabric, thread, scissors..."
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Project Notes
              <textarea
                rows={3}
                value={form.notes ?? ""}
                onChange={(event) => setValue("notes", event.target.value)}
                placeholder="Ideas, sizing, progress notes..."
                className={fieldClass}
              />
            </label>
            <label className={labelClass}>
              Reflection & Tips for Next Time
              <textarea
                rows={3}
                value={form.reflection_notes ?? ""}
                onChange={(event) => setValue("reflection_notes", event.target.value)}
                placeholder="What worked well, sizing/tension tweaks, or tips to remember next time..."
                className={fieldClass}
              />
            </label>

            <section>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className={labelClass}>Inspiration References</h3>
                  <p className="mt-0.5 text-[11px] text-zinc-500">Keep screenshots that guide this project.</p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
                  <ImagePlus className="size-3.5" aria-hidden /> Add images
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(event) => {
                      setReferenceFiles((current) => [
                        ...current,
                        ...Array.from(event.target.files ?? []).filter((file) =>
                          file.type.startsWith("image/"),
                        ),
                      ]);
                      event.currentTarget.value = "";
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
              {form.reference_images.length || referenceFiles.length ? (
                <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                  {form.reference_images.map((image, index) => (
                    <div key={`${image}-${index}`} className="relative shrink-0">
                      <img
                        src={image}
                        alt={`Inspiration reference ${index + 1}`}
                        className="size-16 rounded-lg border border-zinc-200 bg-zinc-50 object-contain"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setValue(
                            "reference_images",
                            form.reference_images.filter((_, entryIndex) => entryIndex !== index),
                          )
                        }
                        aria-label={`Remove inspiration reference ${index + 1}`}
                        className="absolute -right-1.5 -top-1.5 inline-flex size-5 items-center justify-center rounded-full bg-zinc-900 text-white"
                      >
                        <X className="size-3" aria-hidden />
                      </button>
                    </div>
                  ))}
                  {referencePreviewUrls.map((url, index) => (
                    <div key={`${url}-${index}`} className="relative shrink-0">
                      <img
                        src={url}
                        alt={`New inspiration reference ${index + 1}`}
                        className="size-16 rounded-lg border border-zinc-200 bg-zinc-50 object-contain"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setReferenceFiles((current) =>
                            current.filter((_, entryIndex) => entryIndex !== index),
                          )
                        }
                        aria-label={`Remove new inspiration reference ${index + 1}`}
                        className="absolute -right-1.5 -top-1.5 inline-flex size-5 items-center justify-center rounded-full bg-zinc-900 text-white"
                      >
                        <X className="size-3" aria-hidden />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-zinc-400">No inspiration images attached.</p>
              )}
            </section>

            <div>
              <span className={labelClass}>Progress / Finished Photo</span>
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                className={`mt-1.5 overflow-hidden rounded-xl border border-dashed transition ${
                  dragging ? "border-zinc-500 bg-zinc-100" : "border-zinc-300 bg-zinc-50"
                }`}
              >
                {previewUrl || form.image_url ? (
                  <div className="relative">
                    <img
                      src={previewUrl ?? form.image_url ?? ""}
                      alt="Project preview"
                      loading="lazy"
                      className="max-h-64 w-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setImageFile(null);
                        setValue("image_url", null);
                      }}
                      className="absolute right-2 top-2 inline-flex size-8 items-center justify-center rounded-full bg-white/90 text-zinc-700 shadow-sm hover:text-rose-600"
                      aria-label="Remove project photo"
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full flex-col items-center justify-center gap-2 px-4 py-8 text-center text-zinc-500"
                  >
                    <ImagePlus className="size-5" aria-hidden />
                    <span className="text-xs font-medium">Drop a photo, click to browse, or paste it</span>
                    <span className="text-[11px]">Images are compressed to WebP before upload.</span>
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(event) => acceptImage(event.target.files?.[0])}
                className="hidden"
              />
              <p className="mt-1.5 text-[11px] text-zinc-400">Tip: focus this dialog and press Cmd/Ctrl + V to paste a photo.</p>
            </div>
          </div>

          <footer className="sticky bottom-0 -mx-5 mt-6 flex items-center justify-between gap-3 border-t border-zinc-100 bg-white/95 px-5 py-3 backdrop-blur">
            <span className="text-[10px] text-zinc-400">⌘/Ctrl + S or Enter to save</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !form.title.trim() || !form.category.trim()}
                className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Saving..." : project ? "Save Changes" : "Save Project"}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}
