"use client";

import {
  Archive,
  Check,
  Images,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useRef, useState, useEffect, useSyncExternalStore } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import {
  createInspoItems,
  deleteInspoItems,
  deleteInspoItem,
  findExistingInspoHashes,
  promoteInspoItemsToWip,
  updateInspoItem,
  updateInspoItemsArchive,
  updateInspoItemsTags,
} from "@/lib/supabase/queries/inspo-gallery";
import {
  deleteInspoGalleryImage,
  computeFileSha256,
  MAX_INSPO_UPLOADS,
  uploadInspoGalleryImages,
} from "@/lib/supabase/storage/inspo-gallery";
import type { InspoItem } from "@/lib/supabase/types/inspo-gallery";
import {
  WIP_STARTER_CATEGORIES,
  type WipProject,
} from "@/lib/supabase/types/wip-bench";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { ItemGridDensityToggle } from "@/lib/ui/item-grid-density-toggle";
import type { ItemGridDensity } from "@/lib/ui/item-grid-density";

type GalleryTab = "active" | "untagged" | "archived";
const CUSTOM_TAGS_KEY = "inspo_gallery_custom_tags";
const CUSTOM_CATEGORIES_KEY = "wip_bench_custom_categories";
const THUMB_SIZE_KEY = "inspo_gallery_thumb_size";
let fallbackThumbSize: ItemGridDensity = "default";

function subscribeToGallerySettings(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("inspo-gallery-settings", onChange);
  window.addEventListener("inspo-gallery-thumb-size", onChange);
  window.addEventListener("wip-bench-categories", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("inspo-gallery-settings", onChange);
    window.removeEventListener("inspo-gallery-thumb-size", onChange);
    window.removeEventListener("wip-bench-categories", onChange);
  };
}

function getSavedThumbSize(): ItemGridDensity {
  try {
    const saved = localStorage.getItem(THUMB_SIZE_KEY);
    return saved === "compact" || saved === "default" || saved === "large"
      ? saved
      : fallbackThumbSize;
  } catch (error) {
    console.error("[inspo-gallery] could not read thumbnail size:", error);
    return fallbackThumbSize;
  }
}

function getSavedTags() {
  try {
    return localStorage.getItem(CUSTOM_TAGS_KEY) ?? "[]";
  } catch (error) {
    console.error("[inspo-gallery] could not access saved tags:", error);
    return "[]";
  }
}

function getSavedCategories() {
  try {
    return localStorage.getItem(CUSTOM_CATEGORIES_KEY) ?? "[]";
  } catch (error) {
    console.error("[inspo-gallery] could not access saved WIP categories:", error);
    return "[]";
  }
}

function parseSavedList(value: string, context: string) {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? unique(parsed.filter((entry): entry is string => typeof entry === "string"))
      : [];
  } catch (error) {
    console.error(`[inspo-gallery] could not parse saved ${context}:`, error);
    return [];
  }
}

function unique(values: string[]) {
  const seen = new Set<string>();
  return values.map((value) => value.trim()).filter((value) => {
    const key = value.toLocaleLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function parseTags(value: string) {
  return unique(value.split(","));
}

function filenameTitle(filename: string) {
  return filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Inspiration";
}

function TagPill({ children, compact = false }: { children: string; compact?: boolean }) {
  return (
    <span className={`rounded-full border border-zinc-200 bg-zinc-50 font-medium text-zinc-600 ${compact ? "px-1.5 py-0.5 text-[9px]" : "px-2.5 py-1 text-[10px]"}`}>
      {children}
    </span>
  );
}

function Notice({ message, onClose }: { message: string; onClose: () => void }) {
  if (!message) return null;
  const isError = message.startsWith("Could not");
  return (
    <div
      role="status"
      className={`fixed bottom-5 left-1/2 z-[80] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl px-4 py-3 text-xs font-medium text-white shadow-lg ${
        isError ? "bg-rose-700" : "bg-zinc-900"
      }`}
    >
      {!isError ? <Check className="size-3.5 shrink-0" aria-hidden /> : null}
      <span>{message}</span>
      <button type="button" onClick={onClose} aria-label="Dismiss notice">
        <X className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

function ItemEditor({
  item,
  onClose,
  onSave,
}: {
  item: InspoItem;
  onClose: () => void;
  onSave: (patch: Pick<InspoItem, "title" | "tags" | "notes" | "source_url">) => Promise<void>;
}) {
  const [title, setTitle] = useState(item.title);
  const [tags, setTags] = useState(item.tags.join(", "));
  const [notes, setNotes] = useState(item.notes ?? "");
  const [sourceUrl, setSourceUrl] = useState(item.source_url ?? "");
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      await onSave({ title, tags: parseTags(tags), notes, source_url: sourceUrl });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-zinc-900/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section role="dialog" aria-modal="true" aria-labelledby="edit-inspo-title" className="w-full max-w-lg rounded-t-2xl border border-zinc-200 bg-white p-5 shadow-2xl sm:rounded-2xl">
        <header className="mb-4 flex items-center justify-between">
          <h2 id="edit-inspo-title" className="text-base font-semibold text-zinc-900">Edit screenshot</h2>
          <button type="button" onClick={onClose} aria-label="Close editor" className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100"><X className="size-4" aria-hidden /></button>
        </header>
        <img src={item.image_url} alt={item.title} className="mb-4 max-h-56 w-full rounded-xl border border-zinc-200 bg-zinc-50 object-contain" />
        <form onSubmit={submit} className="space-y-3">
          <label className="block text-xs font-medium text-zinc-700">
            Title
            <input required maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm outline-none focus:border-zinc-400" />
          </label>
          <label className="block text-xs font-medium text-zinc-700">
            Tags <span className="font-normal text-zinc-400">(comma separated)</span>
            <input value={tags} onChange={(event) => setTags(event.target.value)} className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm outline-none focus:border-zinc-400" />
          </label>
          <label className="block text-xs font-medium text-zinc-700">
            Note
            <textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm outline-none focus:border-zinc-400" />
          </label>
          <label className="block text-xs font-medium text-zinc-700">
            Source URL <span className="font-normal text-zinc-400">(optional)</span>
            <input type="url" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} placeholder="https://" className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm outline-none focus:border-zinc-400" />
          </label>
          <footer className="flex justify-end gap-2 border-t border-zinc-100 pt-4">
            <button type="button" onClick={onClose} disabled={saving} className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50">Cancel</button>
            <button type="submit" disabled={saving || !title.trim()} className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50">{saving ? "Saving..." : "Save changes"}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function PromoteModal({
  items,
  categories,
  onClose,
  onSubmit,
  onAddCategory,
}: {
  items: InspoItem[];
  categories: string[];
  onClose: () => void;
  onSubmit: (title: string, category: string, status: "active" | "idea") => Promise<void>;
  onAddCategory: (value: string) => string | null;
}) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(categories[0] ?? "");
  const [status, setStatus] = useState<"active" | "idea">("idea");
  const [addingCategory, setAddingCategory] = useState(false);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !category.trim()) return;
    setSaving(true);
    try {
      await onSubmit(title, category, status);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-zinc-900/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section role="dialog" aria-modal="true" aria-labelledby="promote-inspo-title" className="w-full max-w-lg rounded-t-2xl border border-zinc-200 bg-white p-5 shadow-2xl sm:rounded-2xl">
        <header className="mb-4 flex items-center justify-between">
          <div>
            <h2 id="promote-inspo-title" className="text-base font-semibold text-zinc-900">Send to WIP Bench</h2>
            <p className="mt-1 text-xs text-zinc-500">{items.length} inspiration screenshot{items.length === 1 ? "" : "s"} will be attached.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close promotion dialog" className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100"><X className="size-4" aria-hidden /></button>
        </header>
        <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
          {items.map((item) => (
            <img key={item.id} src={item.image_url} alt={item.title} className="size-16 shrink-0 rounded-lg border border-zinc-200 bg-zinc-50 object-contain" />
          ))}
        </div>
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-xs font-medium text-zinc-700">
            Project Title
            <input autoFocus required maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Patchwork weekend tote" className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-sm outline-none focus:border-zinc-400" />
          </label>
          <div>
            <span className="block text-xs font-medium text-zinc-700">Craft Category</span>
            <select required value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 outline-none focus:border-zinc-400">
              {categories.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
            </select>
            <button type="button" onClick={() => setAddingCategory((open) => !open)} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-900"><Plus className="size-3" aria-hidden /> Add category</button>
            {addingCategory ? (
              <div className="mt-2 flex gap-2">
                <input value={categoryDraft} onChange={(event) => setCategoryDraft(event.target.value)} placeholder="New category" className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-xs outline-none focus:border-zinc-400" />
                <button type="button" onClick={() => { const added = onAddCategory(categoryDraft); if (added) { setCategory(added); setCategoryDraft(""); setAddingCategory(false); } }} className="rounded-xl bg-zinc-900 px-3 py-2 text-xs font-medium text-white">Add</button>
              </div>
            ) : null}
          </div>
          <label className="block text-xs font-medium text-zinc-700">
            Stage
            <select value={status} onChange={(event) => setStatus(event.target.value as "active" | "idea")} className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-zinc-400">
              <option value="idea">Ideas</option>
              <option value="active">On the Bench</option>
            </select>
          </label>
          <footer className="flex justify-end gap-2 border-t border-zinc-100 pt-4">
            <button type="button" onClick={onClose} disabled={saving} className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50">Cancel</button>
            <button type="submit" disabled={saving || !title.trim() || !category.trim()} className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50"><Send className="size-3.5" aria-hidden />{saving ? "Sending..." : "Create WIP project"}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}

export function InspoGalleryDashboard({
  initialItems,
  initialProjects,
}: {
  initialItems: InspoItem[];
  initialProjects: WipProject[];
}) {
  const supabase = useMemo(() => createBrowserClientInstance(), []);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastSelectedIndex = useRef<number | null>(null);
  const [items, setItems] = useState(initialItems);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [tab, setTab] = useState<GalleryTab>("active");
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState("");
  const [unsavedTags, setUnsavedTags] = useState<string[]>([]);
  const [unsavedCategories, setUnsavedCategories] = useState<string[]>([]);
  const savedTags = useSyncExternalStore(subscribeToGallerySettings, getSavedTags, () => "[]");
  const savedCategories = useSyncExternalStore(subscribeToGallerySettings, getSavedCategories, () => "[]");
  const thumbSize: ItemGridDensity = useSyncExternalStore(
    subscribeToGallerySettings,
    getSavedThumbSize,
    (): ItemGridDensity => "default",
  );
  const customTags = useMemo(() => unique([...parseSavedList(savedTags, "tags"), ...unsavedTags]), [savedTags, unsavedTags]);
  const customCategories = useMemo(() => unique([...parseSavedList(savedCategories, "WIP categories"), ...unsavedCategories]), [savedCategories, unsavedCategories]);
  const [newTag, setNewTag] = useState("");
  const [addingTag, setAddingTag] = useState(false);
  const [batchTags, setBatchTags] = useState("");
  const [editing, setEditing] = useState<InspoItem | null>(null);
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [lightboxTagDraft, setLightboxTagDraft] = useState("");
  const [applyTagChoice, setApplyTagChoice] = useState("");
  const [applyTagDraft, setApplyTagDraft] = useState("");
  const [removeTagChoice, setRemoveTagChoice] = useState("");
  const [promoting, setPromoting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    function handlePaste(event: ClipboardEvent) {
      const files = Array.from(event.clipboardData?.items ?? [])
        .filter((entry) => entry.type.startsWith("image/"))
        .flatMap((entry) => {
          const file = entry.getAsFile();
          return file ? [file] : [];
        });
      if (files.length) {
        event.preventDefault();
        void uploadFiles(files);
      }
    }
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  });

  const tags = useMemo(
    () => unique([...items.flatMap((item) => item.tags), ...customTags]).sort((a, b) => a.localeCompare(b)),
    [items, customTags],
  );
  const categories = useMemo(
    () => unique([
      ...WIP_STARTER_CATEGORIES,
      ...initialProjects.map((project) => project.category),
      ...customCategories,
    ]),
    [initialProjects, customCategories],
  );
  const selectedItems = useMemo(
    () => selectedIds.flatMap((id) => {
      const item = items.find((entry) => entry.id === id);
      return item ? [item] : [];
    }),
    [items, selectedIds],
  );
  const sharedSelectedTags = useMemo(() => {
    const [first, ...rest] = selectedItems;
    return first
      ? first.tags.filter((tag) =>
          rest.every((item) =>
            item.tags.some((itemTag) => itemTag.toLocaleLowerCase() === tag.toLocaleLowerCase()),
          ),
        )
      : [];
  }, [selectedItems]);
  const visibleItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return items.filter((item) => {
      const tabMatches = tab === "archived"
        ? item.is_archived
        : !item.is_archived && (tab !== "untagged" || item.tags.length === 0);
      const tagMatches = !activeTag || item.tags.some((tag) => tag.toLocaleLowerCase() === activeTag.toLocaleLowerCase());
      const searchMatches = !query || [item.title, item.notes, ...item.tags].some((value) => value?.toLocaleLowerCase().includes(query));
      return tabMatches && tagMatches && searchMatches;
    });
  }, [items, tab, activeTag, search]);
  const lightboxIndex = visibleItems.findIndex((item) => item.id === lightboxId);
  const lightboxItem = lightboxId
    ? items.find((item) => item.id === lightboxId) ?? null
    : null;
  const allVisibleSelected =
    visibleItems.length > 0 && visibleItems.every((item) => selectedIds.includes(item.id));
  const selectedRemoveTag = sharedSelectedTags.some(
    (tag) => tag.toLocaleLowerCase() === removeTagChoice.toLocaleLowerCase(),
  )
    ? removeTagChoice
    : sharedSelectedTags[0] ?? "";

  useEffect(() => {
    lastSelectedIndex.current = null;
  }, [tab, activeTag, search]);

  useEffect(() => {
    function handleGalleryKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (promoting) setPromoting(false);
        setSelectedIds([]);
        lastSelectedIndex.current = null;
        setLightboxId(null);
        return;
      }
      if (!lightboxId) return;
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable ||
          event.target instanceof HTMLInputElement ||
          event.target instanceof HTMLTextAreaElement)
      ) {
        return;
      } else if (event.key === "ArrowLeft" && lightboxIndex > 0) {
        event.preventDefault();
        setLightboxId(visibleItems[lightboxIndex - 1].id);
      } else if (
        event.key === "ArrowRight" &&
        lightboxIndex >= 0 &&
        lightboxIndex < visibleItems.length - 1
      ) {
        event.preventDefault();
        setLightboxId(visibleItems[lightboxIndex + 1].id);
      }
    }
    window.addEventListener("keydown", handleGalleryKeyDown);
    return () => window.removeEventListener("keydown", handleGalleryKeyDown);
  }, [lightboxId, lightboxIndex, promoting, visibleItems]);

  function showNotice(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 4200);
  }

  function changeThumbSize(next: ItemGridDensity) {
    try {
      localStorage.setItem(THUMB_SIZE_KEY, next);
    } catch (error) {
      console.error("[inspo-gallery] could not save thumbnail size:", error);
      fallbackThumbSize = next;
      showNotice("Thumbnail size changed, but could not be saved in this browser.");
    }
    window.dispatchEvent(new Event("inspo-gallery-thumb-size"));
  }

  function addCustomTags(values: string[]) {
    const additions = unique(values).filter(
      (tag) => !tags.some((entry) => entry.toLocaleLowerCase() === tag.toLocaleLowerCase()),
    );
    if (!additions.length) return;
    const next = unique([...customTags, ...additions]);
    try {
      localStorage.setItem(CUSTOM_TAGS_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event("inspo-gallery-settings"));
    } catch (error) {
      console.error("[inspo-gallery] could not save custom tag:", error);
      showNotice("Tag added for now, but could not save it in this browser.");
      setUnsavedTags((current) => unique([...current, ...additions]));
    }
  }

  function addCustomTag(value: string) {
    const tag = value.trim();
    if (!tag) return null;
    const existing = tags.find((entry) => entry.toLocaleLowerCase() === tag.toLocaleLowerCase());
    if (existing) return existing;
    addCustomTags([tag]);
    return tag;
  }

  function addCustomCategory(value: string) {
    const category = value.trim();
    if (!category) return null;
    const existing = categories.find((entry) => entry.toLocaleLowerCase() === category.toLocaleLowerCase());
    if (existing) return existing;
    const next = unique([...customCategories, category]);
    try {
      localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event("wip-bench-categories"));
    } catch (error) {
      console.error("[inspo-gallery] could not save custom WIP category:", error);
      showNotice("Category added for now, but could not save it in this browser.");
      setUnsavedCategories((current) => unique([...current, category]));
    }
    return category;
  }

  async function uploadFiles(files: File[]) {
    if (busy) return;
    if (!files.length) return;
    if (files.length > MAX_INSPO_UPLOADS) {
      showNotice(`Could not upload: choose no more than ${MAX_INSPO_UPLOADS} screenshots at once.`);
      return;
    }
    setBusy(true);
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("Please sign in again to upload screenshots.");
      const hashedFiles = await Promise.all(
        files.map(async (file) => ({
          file,
          contentHash: await computeFileSha256(file),
        })),
      );
      if (
        hashedFiles.some(
          ({ file }) =>
            !file.type.startsWith("image/") &&
            !/\.(heic|heif)$/i.test(file.name),
        )
      ) {
        throw new Error("Every selected file must be an image.");
      }

      const batchHashes = new Set<string>();
      const uniqueFiles = hashedFiles.filter(({ contentHash }) => {
        if (batchHashes.has(contentHash)) return false;
        batchHashes.add(contentHash);
        return true;
      });
      const existingHashes = await findExistingInspoHashes(
        supabase,
        uniqueFiles.map(({ contentHash }) => contentHash),
      );
      const newFiles = uniqueFiles.filter(
        ({ contentHash }) => !existingHashes.has(contentHash),
      );
      const repeatedInBatchCount = files.length - uniqueFiles.length;
      const existingCount = uniqueFiles.length - newFiles.length;

      if (!newFiles.length) {
        if (existingCount === files.length) {
          showNotice(`All ${files.length} screenshot${files.length === 1 ? "" : "s"} ${files.length === 1 ? "is" : "are"} already in your Inspo Gallery.`);
        } else {
          const duplicateDetails = [
            existingCount ? `${existingCount} already in your gallery` : "",
            repeatedInBatchCount ? `${repeatedInBatchCount} repeated in this batch` : "",
          ].filter(Boolean).join(", ");
          showNotice(`All ${files.length} screenshots were duplicates (${duplicateDetails}).`);
        }
        return;
      }

      const uploaded = await uploadInspoGalleryImages(
        supabase,
        authData.user.id,
        newFiles.map(({ file }) => file),
      );
      const batchTagList = parseTags(batchTags);
      const result = await createInspoItems(
        supabase,
        uploaded.map((image, index) => ({
          title: filenameTitle(newFiles[index].file.name),
          image_url: image.imageUrl,
          image_path: image.imagePath,
          content_hash: newFiles[index].contentHash,
          tags: batchTagList,
          notes: null,
          source_url: null,
        })),
      );
      if (result.error || !result.data) {
        const { error: cleanupError } = await supabase.storage
          .from("inspo-gallery-images")
          .remove(uploaded.map((image) => image.imagePath));
        if (cleanupError) console.error("[inspo-gallery] could not clean up uploaded screenshots:", cleanupError);
        throw result.error ?? new Error("Screenshot records were not returned after upload.");
      }
      setItems((current) => [...result.data!, ...current]);
      setTab("active");
      setSelectedIds([]);
      const skippedCount = files.length - newFiles.length;
      if (!skippedCount) {
        showNotice(`${result.data.length} screenshot${result.data.length === 1 ? "" : "s"} added.`);
      } else {
        const duplicateDetails = [
          existingCount ? `${existingCount} already in your gallery` : "",
          repeatedInBatchCount ? `${repeatedInBatchCount} repeated in this batch` : "",
        ].filter(Boolean).join(", ");
        showNotice(`Uploaded ${result.data.length} screenshot${result.data.length === 1 ? "" : "s"} (skipped ${skippedCount} duplicate${skippedCount === 1 ? "" : "s"}: ${duplicateDetails}).`);
      }
    } catch (error) {
      showNotice(`Could not upload screenshots: ${formatSupabaseError(error)}`);
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function archiveItems(ids: string[], archived: boolean) {
    setBusy(true);
    const result = await updateInspoItemsArchive(supabase, ids, archived);
    if (result.error) {
      showNotice(`Could not ${archived ? "archive" : "unarchive"} screenshots: ${formatSupabaseError(result.error)}`);
    } else {
      setItems((current) => current.map((item) => ids.includes(item.id) ? { ...item, is_archived: archived } : item));
      setSelectedIds([]);
      showNotice(archived ? "Screenshots archived." : "Screenshots restored to the active inbox.");
    }
    setBusy(false);
  }

  async function applyTagsToSelected(tagsToApply: string[]) {
    const additions = unique(tagsToApply);
    if (!selectedItems.length || !additions.length) return;
    setBusy(true);
    const ids = selectedItems.map((item) => item.id);
    const result = await updateInspoItemsTags(supabase, ids, additions);
    if (result.error) {
      showNotice(`Could not apply tags: ${formatSupabaseError(result.error)}`);
    } else {
      const selected = new Set(ids);
      setItems((current) =>
        current.map((item) =>
          selected.has(item.id)
            ? { ...item, tags: unique([...item.tags, ...additions]) }
            : item,
        ),
      );
      addCustomTags(additions);
      setApplyTagChoice("");
      setApplyTagDraft("");
      showNotice(`Tag${additions.length === 1 ? "" : "s"} applied to ${ids.length} screenshot${ids.length === 1 ? "" : "s"}.`);
    }
    setBusy(false);
  }

  async function removeTagFromSelected(tag: string) {
    if (!tag || !selectedItems.length) return;
    setBusy(true);
    const ids = selectedItems.map((item) => item.id);
    const result = await updateInspoItemsTags(supabase, ids, [], [tag]);
    if (result.error) {
      showNotice(`Could not remove tag: ${formatSupabaseError(result.error)}`);
    } else {
      const selected = new Set(ids);
      setItems((current) =>
        current.map((item) =>
          selected.has(item.id)
            ? {
                ...item,
                tags: item.tags.filter(
                  (itemTag) => itemTag.toLocaleLowerCase() !== tag.toLocaleLowerCase(),
                ),
              }
            : item,
        ),
      );
      setRemoveTagChoice("");
      showNotice(`“${tag}” removed from ${ids.length} screenshot${ids.length === 1 ? "" : "s"}.`);
    }
    setBusy(false);
  }

  async function deleteSelected() {
    if (!selectedItems.length) return;
    if (!window.confirm(`Delete ${selectedItems.length} selected screenshot${selectedItems.length === 1 ? "" : "s"}? This cannot be undone.`)) return;
    setBusy(true);
    const itemsToDelete = selectedItems;
    const ids = itemsToDelete.map((item) => item.id);
    const result = await deleteInspoItems(supabase, ids);
    if (result.error) {
      showNotice(`Could not delete selected screenshots: ${formatSupabaseError(result.error)}`);
    } else {
      setItems((current) => current.filter((item) => !ids.includes(item.id)));
      setSelectedIds([]);
      setLightboxId(null);
      const storageResults = await Promise.all(
        itemsToDelete.map((item) => deleteInspoGalleryImage(supabase, item.image_path)),
      );
      const storageError = storageResults.find((storageResult) => storageResult.error)?.error;
      if (storageError) {
        showNotice(`Screenshots deleted, but some stored images could not be deleted: ${formatSupabaseError(storageError)}`);
      } else {
        showNotice(`${ids.length} screenshot${ids.length === 1 ? "" : "s"} deleted.`);
      }
    }
    setBusy(false);
  }

  async function saveItem(item: InspoItem, patch: Pick<InspoItem, "title" | "tags" | "notes" | "source_url">) {
    const result = await updateInspoItem(supabase, item.id, patch);
    if (result.error || !result.data) {
      showNotice(`Could not save screenshot: ${formatSupabaseError(result.error)}`);
    } else {
      setItems((current) => current.map((entry) => entry.id === item.id ? result.data! : entry));
      setEditing(null);
      showNotice("Screenshot updated.");
    }
  }

  async function addTagsToLightbox(item: InspoItem, value: string) {
    const additions = parseTags(value);
    if (!additions.length) return;
    setBusy(true);
    const result = await updateInspoItem(supabase, item.id, {
      tags: unique([...item.tags, ...additions]),
    });
    if (result.error || !result.data) {
      showNotice(`Could not add tag: ${formatSupabaseError(result.error)}`);
    } else {
      setItems((current) => current.map((entry) => entry.id === item.id ? result.data! : entry));
      addCustomTags(additions);
      showNotice("Tag added.");
    }
    setBusy(false);
  }

  async function removeItem(item: InspoItem) {
    if (!window.confirm(`Delete “${item.title}”? This cannot be undone.`)) return;
    setBusy(true);
    const result = await deleteInspoItem(supabase, item.id);
    if (result.error) {
      showNotice(`Could not delete screenshot: ${formatSupabaseError(result.error)}`);
    } else {
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setSelectedIds((current) => current.filter((id) => id !== item.id));
      const storageResult = await deleteInspoGalleryImage(supabase, item.image_path);
      if (storageResult.error) {
        showNotice(`Screenshot removed, but its stored image could not be deleted: ${formatSupabaseError(storageResult.error)}`);
      } else {
        showNotice("Screenshot deleted.");
      }
    }
    setBusy(false);
  }

  async function promoteSelected(title: string, category: string, status: "active" | "idea") {
    setBusy(true);
    const result = await promoteInspoItemsToWip(supabase, {
      ids: selectedIds,
      title,
      category,
      status,
    });
    if (result.error || !result.data) {
      showNotice(`Could not send screenshots to WIP Bench: ${formatSupabaseError(result.error)}`);
    } else {
      const promoted = new Set(selectedIds);
      setItems((current) => current.map((item) =>
        promoted.has(item.id)
          ? { ...item, is_archived: true, promoted_wip_id: result.data!.id }
          : item,
      ));
      setSelectedIds([]);
      setPromoting(false);
      showNotice("WIP project created; screenshots moved to Archived.");
    }
    setBusy(false);
  }

  function toggleSelected(id: string, index: number, shiftKey = false) {
    const previousIndex = lastSelectedIndex.current;
    if (shiftKey && previousIndex !== null) {
      const start = Math.min(previousIndex, index);
      const end = Math.max(previousIndex, index);
      const rangeIds = visibleItems.slice(start, end + 1).map((item) => item.id);
      setSelectedIds((current) => [...new Set([...current, ...rangeIds])]);
    } else {
      setSelectedIds((current) =>
        current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
      );
    }
    lastSelectedIndex.current = index;
  }

  return (
    <main
      className={`mx-auto w-full max-w-7xl flex-1 bg-zinc-50 px-4 py-8 sm:px-6 lg:px-8 ${dragging ? "outline outline-2 outline-dashed outline-zinc-400 outline-offset-[-12px]" : ""}`}
      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
      onDragLeave={(event) => { if (event.currentTarget === event.target) setDragging(false); }}
      onDrop={(event) => { event.preventDefault(); setDragging(false); void uploadFiles(Array.from(event.dataTransfer.files)); }}
    >
      <header className="flex flex-col justify-between gap-5 border-b border-zinc-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 flex items-center gap-2 text-zinc-500">
            <Images className="size-4" aria-hidden />
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em]">Creative &amp; Media</span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl">Inspo Gallery</h1>
          <p className="mt-2 text-sm text-zinc-500">Saved screenshots, colorways, recipes &amp; project sparks</p>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          <label className="text-[11px] text-zinc-500">
            Batch tags <span className="text-zinc-400">(optional, comma separated)</span>
            <input value={batchTags} onChange={(event) => setBatchTags(event.target.value)} placeholder="e.g. color ideas, recipes" className="mt-1 block w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 outline-none focus:border-zinc-400 sm:w-72" />
          </label>
          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white shadow-sm transition hover:bg-zinc-700 disabled:opacity-50">
            <Plus className="size-4" aria-hidden /> {busy ? "Working..." : "Upload Screenshots"}
          </button>
          <input ref={fileInputRef} type="file" accept="image/*,.heic,.heif" multiple onChange={(event) => void uploadFiles(Array.from(event.target.files ?? []))} className="hidden" />
        </div>
      </header>

      <section className="mt-5 space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5" aria-label="Inspiration filters">
        <div className="relative max-w-xl">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search screenshots, notes, or tags..." aria-label="Search inspiration" className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2.5 pl-9 pr-3 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white" />
        </div>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Screenshot view">
          {([
            ["active", "Active Inbox"],
            ["untagged", "Untagged"],
            ["archived", "Archived"],
          ] as const).map(([value, label]) => (
            <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => { setTab(value); setSelectedIds([]); }} className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${tab === value ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"}`}>{label}</button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Tags</span>
          <button type="button" onClick={() => setActiveTag("")} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${activeTag ? "border-zinc-200 bg-white text-zinc-600" : "border-zinc-900 bg-zinc-900 text-white"}`}>All</button>
          {tags.map((tag) => (
            <button key={tag} type="button" onClick={() => setActiveTag(activeTag === tag ? "" : tag)} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${activeTag === tag ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"}`}>{tag}</button>
          ))}
          {addingTag ? (
            <form onSubmit={(event) => { event.preventDefault(); const tag = addCustomTag(newTag); if (tag) { setActiveTag(tag); setNewTag(""); setAddingTag(false); } }} className="flex gap-1">
              <input autoFocus value={newTag} onChange={(event) => setNewTag(event.target.value)} placeholder="Tag name" aria-label="New tag name" className="w-28 rounded-lg border border-zinc-200 px-2 py-1.5 text-xs outline-none focus:border-zinc-400" />
              <button type="submit" className="rounded-lg bg-zinc-900 px-2.5 text-xs font-medium text-white">Add</button>
              <button type="button" onClick={() => setAddingTag(false)} aria-label="Cancel adding tag" className="rounded-lg px-1.5 text-zinc-500 hover:bg-zinc-100"><X className="size-3.5" aria-hidden /></button>
            </form>
          ) : (
            <button type="button" onClick={() => setAddingTag(true)} className="inline-flex items-center gap-1 rounded-full border border-dashed border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50"><Plus className="size-3" aria-hidden /> Add tag</button>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!visibleItems.length || allVisibleSelected}
              onClick={() => {
                const visibleIds = visibleItems.map((item) => item.id);
                setSelectedIds((current) => [...new Set([...current, ...visibleIds])]);
                lastSelectedIndex.current = null;
              }}
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
            >
              Select all
            </button>
            {selectedIds.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedIds([]);
                  lastSelectedIndex.current = null;
                }}
                className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Deselect all
              </button>
            ) : null}
          </div>
          <ItemGridDensityToggle value={thumbSize} onChange={changeThumbSize} />
        </div>
      </section>

      {selectedItems.length ? (
        <div className="fixed bottom-4 left-1/2 z-50 flex max-h-[60vh] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 flex-col gap-2 overflow-y-auto rounded-2xl border border-zinc-700 bg-zinc-900 p-3 text-white shadow-xl sm:bottom-6">
          <div className="flex items-center justify-between">
            <span className="px-1 text-xs font-medium">{selectedItems.length} selected</span>
            <button type="button" onClick={() => { setSelectedIds([]); lastSelectedIndex.current = null; }} className="rounded-lg px-2 py-1 text-xs text-zinc-300 hover:bg-zinc-800 hover:text-white">Deselect all</button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Choose an existing tag to apply"
              value={applyTagChoice}
              onChange={(event) => setApplyTagChoice(event.target.value)}
              className="max-w-40 rounded-lg border border-zinc-600 bg-zinc-800 px-2.5 py-2 text-xs text-white outline-none focus:border-zinc-400"
            >
              <option value="">Existing tag...</option>
              {tags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
            </select>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void applyTagsToSelected(unique([
                  ...parseTags(applyTagDraft),
                  ...(applyTagChoice ? [applyTagChoice] : []),
                ]));
              }}
              className="flex min-w-48 flex-1 gap-1.5"
            >
              <input
                value={applyTagDraft}
                onChange={(event) => setApplyTagDraft(event.target.value)}
                placeholder="Add or apply tag..."
                aria-label="Add or apply tag"
                className="min-w-0 flex-1 rounded-lg border border-zinc-600 bg-zinc-800 px-2.5 py-2 text-xs text-white outline-none placeholder:text-zinc-400 focus:border-zinc-400"
              />
              <button
                type="submit"
                disabled={busy || (!applyTagDraft.trim() && !applyTagChoice)}
                className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-100 disabled:opacity-50"
              >
                Apply
              </button>
            </form>
            {sharedSelectedTags.length ? (
              <>
                <select
                  aria-label="Choose a shared tag to remove"
                  value={selectedRemoveTag}
                  onChange={(event) => setRemoveTagChoice(event.target.value)}
                  className="max-w-40 rounded-lg border border-zinc-600 bg-zinc-800 px-2.5 py-2 text-xs text-white outline-none focus:border-zinc-400"
                >
                  {sharedSelectedTags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
                </select>
                <button type="button" disabled={busy} onClick={() => void removeTagFromSelected(selectedRemoveTag)} className="rounded-lg border border-zinc-600 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50">Remove Tag</button>
              </>
            ) : null}
            <button type="button" disabled={busy} onClick={() => setPromoting(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-100 disabled:opacity-50"><Send className="size-3.5" aria-hidden /> Send to WIP Bench ({selectedItems.length})</button>
            <button type="button" disabled={busy} onClick={() => void archiveItems(selectedItems.map((item) => item.id), tab !== "archived")} className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-600 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"><Archive className="size-3.5" aria-hidden /> {tab === "archived" ? "Unarchive Selected" : "Archive Selected"}</button>
            <button type="button" disabled={busy} onClick={() => void deleteSelected()} className="inline-flex items-center gap-1.5 rounded-xl border border-rose-900/70 px-3 py-2 text-xs font-medium text-rose-200 hover:bg-rose-950 disabled:opacity-50"><Trash2 className="size-3.5" aria-hidden /> Delete Selected</button>
          </div>
        </div>
      ) : null}

      <section className="mt-6" aria-label="Screenshots">
        {visibleItems.length ? (
          <div className={thumbSize === "compact"
            ? "columns-3 gap-2.5 sm:columns-5 lg:columns-7 xl:columns-8"
            : thumbSize === "large"
              ? "columns-1 gap-5 sm:columns-2 lg:columns-3"
              : "columns-2 gap-4 sm:columns-3 lg:columns-4"}>
            {visibleItems.map((item, index) => (
              <article key={item.id} className={`inline-block w-full break-inside-avoid overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm ${thumbSize === "compact" ? "mb-2.5" : thumbSize === "large" ? "mb-5" : "mb-4"}`}>
                <div className="relative">
                  <button type="button" onClick={() => setLightboxId(item.id)} aria-label={`Preview ${item.title}`} className="block w-full cursor-zoom-in bg-zinc-50">
                    <img src={item.image_url} alt={item.title} loading="lazy" className="h-auto w-full rounded-t-xl object-contain" />
                  </button>
                  <label className="absolute left-2 top-2 inline-flex size-7 cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white/95 shadow-sm" aria-label={`Select ${item.title}`}>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(item.id)}
                      onChange={(event) => {
                        const nativeEvent = event.nativeEvent;
                        toggleSelected(
                          item.id,
                          index,
                          nativeEvent instanceof MouseEvent && nativeEvent.shiftKey,
                        );
                      }}
                      className="size-4 accent-zinc-900"
                    />
                  </label>
                </div>
                <div className={`space-y-2.5 ${thumbSize === "compact" ? "p-2" : "p-3"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className={`min-w-0 break-words font-semibold text-zinc-900 ${thumbSize === "compact" ? "text-[10px]" : "text-xs"}`}>{item.title}</h2>
                    {item.promoted_wip_id ? <a href="/wip-bench" className="shrink-0 rounded-full border border-violet-200 bg-violet-50 px-2 py-1 text-[9px] font-medium text-violet-700 hover:bg-violet-100">In WIP Bench</a> : null}
                  </div>
                  {item.tags.length ? <div className="flex flex-wrap gap-1">{item.tags.map((tag) => <TagPill key={tag} compact={thumbSize === "compact"}>{tag}</TagPill>)}</div> : null}
                  {thumbSize !== "compact" && item.notes ? <p className="whitespace-pre-wrap break-words text-[11px] leading-relaxed text-zinc-600">{item.notes}</p> : null}
                  {thumbSize !== "compact" && item.source_url ? <a href={item.source_url} target="_blank" rel="noopener noreferrer" className="block truncate text-[10px] text-zinc-500 underline decoration-zinc-300 underline-offset-2">{item.source_url}</a> : null}
                  <div className={`flex flex-wrap items-center gap-1 border-t border-zinc-100 ${thumbSize === "compact" ? "px-2 py-1.5 text-xs" : "pt-2"}`}>
                    <button type="button" onClick={() => setEditing(item)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-medium text-zinc-600 hover:bg-zinc-100"><Pencil className="size-3" aria-hidden /> Edit</button>
                    <button type="button" onClick={() => void archiveItems([item.id], !item.is_archived)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-medium text-zinc-600 hover:bg-zinc-100"><Archive className="size-3" aria-hidden /> {item.is_archived ? "Unarchive" : "Archive"}</button>
                    <button type="button" onClick={() => { setSelectedIds([item.id]); setPromoting(true); }} className="ml-auto inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2 py-1.5 text-[10px] font-medium text-white hover:bg-zinc-700">→ WIP Bench</button>
                    <button type="button" onClick={() => void removeItem(item)} aria-label={`Delete ${item.title}`} className="inline-flex size-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="size-3.5" aria-hidden /></button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-5 py-14 text-center">
            <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-zinc-100 text-zinc-500"><Images className="size-5" aria-hidden /></div>
            <h2 className="mt-3 text-sm font-medium text-zinc-800">{search || activeTag ? "No screenshots match these filters" : tab === "archived" ? "Nothing archived yet" : tab === "untagged" ? "All screenshots have tags" : "Your inspiration starts here"}</h2>
            <p className="mt-1 text-xs text-zinc-500">Drop screenshots here, paste with Cmd/Ctrl + V, or upload from your device.</p>
            <button type="button" onClick={() => fileInputRef.current?.click()} className="mt-4 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-700">+ Upload Screenshots</button>
          </div>
        )}
      </section>

      {lightboxItem ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-zinc-900/75 p-2 backdrop-blur-[2px] sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setLightboxId(null);
          }}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="inspo-lightbox-title" className="flex max-h-[96vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl lg:flex-row">
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-zinc-50 p-2 sm:p-5">
              <img src={lightboxItem.image_url} alt={lightboxItem.title} className="max-h-[82vh] w-auto max-w-full object-contain" />
            </div>
            <aside className="flex max-h-[42vh] w-full shrink-0 flex-col overflow-y-auto border-t border-zinc-200 bg-white p-4 sm:p-5 lg:max-h-[96vh] lg:w-80 lg:border-l lg:border-t-0">
              <header className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">Inspo Gallery</p>
                  <h2 id="inspo-lightbox-title" className="mt-1 break-words text-base font-semibold text-zinc-900">{lightboxItem.title}</h2>
                </div>
                <button type="button" onClick={() => setLightboxId(null)} aria-label="Close preview" className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100"><X className="size-4" aria-hidden /></button>
              </header>
              {lightboxItem.notes ? <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-600">{lightboxItem.notes}</p> : null}
              {lightboxItem.source_url ? <a href={lightboxItem.source_url} target="_blank" rel="noopener noreferrer" className="mt-3 block break-all text-xs text-zinc-500 underline decoration-zinc-300 underline-offset-2">{lightboxItem.source_url}</a> : null}
              <div className="mt-4 flex flex-wrap gap-1.5">
                {lightboxItem.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setActiveTag(tag);
                      setLightboxId(null);
                    }}
                    title={`Filter by ${tag}`}
                    className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[10px] font-medium text-zinc-600 hover:border-zinc-400 hover:text-zinc-900"
                  >
                    {tag}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void addTagsToLightbox(lightboxItem, lightboxTagDraft);
                  setLightboxTagDraft("");
                }}
                className="mt-3 flex gap-2"
              >
                <input value={lightboxTagDraft} onChange={(event) => setLightboxTagDraft(event.target.value)} placeholder="+ Add tag" aria-label="Add tag to screenshot" className="min-w-0 flex-1 rounded-lg border border-zinc-200 px-2.5 py-2 text-xs outline-none placeholder:text-zinc-400 focus:border-zinc-400" />
                <button type="submit" disabled={busy || !lightboxTagDraft.trim()} className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50">Add</button>
              </form>
              <div className="mt-auto pt-5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={lightboxIndex <= 0}
                    onClick={() => setLightboxId(visibleItems[lightboxIndex - 1]?.id ?? lightboxItem.id)}
                    className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                  >
                    ← Previous
                  </button>
                  <span className="text-[10px] text-zinc-400">{lightboxIndex >= 0 ? `${lightboxIndex + 1} / ${visibleItems.length}` : "Filtered out"}</span>
                  <button
                    type="button"
                    disabled={lightboxIndex < 0 || lightboxIndex >= visibleItems.length - 1}
                    onClick={() => setLightboxId(visibleItems[lightboxIndex + 1]?.id ?? lightboxItem.id)}
                    className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                  >
                    Next →
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 border-t border-zinc-100 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedIds([lightboxItem.id]);
                      setPromoting(true);
                      setLightboxId(null);
                    }}
                    className="flex-1 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-700"
                  >
                    → WIP Bench
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setLightboxId(null);
                      void archiveItems([lightboxItem.id], !lightboxItem.is_archived);
                    }}
                    className="flex-1 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                  >
                    {lightboxItem.is_archived ? "Unarchive" : "Archive"}
                  </button>
                </div>
              </div>
            </aside>
          </section>
        </div>
      ) : null}
      {dragging ? <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-white/70 text-sm font-medium text-zinc-700">Drop screenshots to upload</div> : null}
      <Notice message={notice} onClose={() => setNotice("")} />
      {editing ? <ItemEditor item={editing} onClose={() => setEditing(null)} onSave={(patch) => saveItem(editing, patch)} /> : null}
      {promoting ? <PromoteModal items={selectedItems} categories={categories} onClose={() => setPromoting(false)} onSubmit={promoteSelected} onAddCategory={addCustomCategory} /> : null}
    </main>
  );
}
