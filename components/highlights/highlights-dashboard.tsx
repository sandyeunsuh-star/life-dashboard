"use client";

import imageCompression from "browser-image-compression";
import {
  Archive,
  ChevronDown,
  ImagePlus,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  HIGHLIGHT_TAG_PRESETS,
  type HighlightReflectionPrompt,
} from "@/lib/highlights/constants";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  createLifeHighlightItem,
  createLifeReleaseKeepItem,
  createMonthHighlightEdition,
  deleteLifeHighlightItem,
  deleteLifeReleaseKeepItem,
  fetchHighlightsEditionSnapshot,
  formatEditionLabel,
  updateLifeHighlightEdition,
  updateLifeHighlightItem,
  updateLifeReleaseKeepItem,
} from "@/lib/supabase/queries/highlights";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import { uploadLifeMemoryImageFromFile } from "@/lib/supabase/storage/memory-images";
import type {
  HighlightsEditionSnapshot,
  LifeHighlightEditionRow,
  LifeHighlightItemRow,
  LifeReleaseKeepItemRow,
} from "@/lib/supabase/types/highlights";

function nextMonthEditionTarget(editions: LifeHighlightEditionRow[]) {
  const monthEditions = editions.filter((e) => e.edition_kind === "month");
  if (monthEditions.length === 0) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }
  const latest = [...monthEditions].sort((a, b) => {
    const ka = a.year * 100 + (a.month ?? 0);
    const kb = b.year * 100 + (b.month ?? 0);
    return kb - ka;
  })[0]!;
  let year = latest.year;
  let month = (latest.month ?? 12) + 1;
  if (month > 12) {
    month = 1;
    year += 1;
  }
  return { year, month };
}

function monthEditionLabel(year: number, month: number) {
  const name = new Intl.DateTimeFormat("en-US", { month: "long" }).format(
    new Date(year, month - 1, 1),
  );
  return `${name} ${year}`;
}

type HighlightComposeDraft = {
  title: string;
  moment_date: string;
  story: string;
  photo_url: string;
  tags: string[];
  customTag: string;
};

function highlightItemToDraft(item: LifeHighlightItemRow): HighlightComposeDraft {
  return {
    title: item.title,
    moment_date: item.moment_date ?? "",
    story: item.story ?? "",
    photo_url: item.photo_url ?? "",
    tags: [...item.tags],
    customTag: "",
  };
}

function parseMomentDateParts(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map((part) => Number(part));
  if (!y || !m || !d) return null;
  return { y, m, d, date: new Date(y, m - 1, d) };
}

function formatMomentDateEyebrow(isoDate: string) {
  const parts = parseMomentDateParts(isoDate);
  if (!parts) return isoDate;
  const month = new Intl.DateTimeFormat("en-US", { month: "short" })
    .format(parts.date)
    .toUpperCase();
  return `${month} ${parts.d} · ${parts.y}`;
}

function formatMomentDateLong(isoDate: string) {
  const parts = parseMomentDateParts(isoDate);
  if (!parts) return isoDate;
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(parts.date);
}

function sanitizeImageFilename(name: string) {
  const base = name
    .replace(/\.[^.]+$/, "")
    .replace(/[^\x20-\x7E]/g, "_")
    .replace(/[/\\?%*:|"<>]/g, "_")
    .replace(/_+/g, "_")
    .trim();
  return (base || "highlight").slice(0, 80);
}

const IMAGE_COMPRESSION_OPTS = {
  maxSizeMB: 0.85,
  maxWidthOrHeight: 1600,
  useWebWorker: true,
  fileType: "image/webp" as const,
};

function TagPill({
  label,
  active,
  onClick,
}: {
  label: string;
  active?: boolean;
  onClick?: () => void;
}) {
  const Comp = onClick ? "button" : "span";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
        active
          ? "border-stone-800 bg-stone-900 text-white"
          : "border-stone-200 bg-white/90 text-stone-600 hover:border-stone-300"
      }`}
    >
      {label}
    </Comp>
  );
}

function PolaroidPhoto({
  src,
  alt,
  className = "",
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  return (
    <div
      className={`p-2 bg-white border border-stone-200/80 shadow-sm ${className}`}
    >
      <div className="relative w-full overflow-hidden rounded-sm bg-stone-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="block h-auto w-full object-cover" />
      </div>
    </div>
  );
}

function HighlightMemoryEntry({
  item,
  index,
  sealed,
  isEditing,
  draft,
  onDraftChange,
  pendingPhotoPreview,
  saving,
  onEdit,
  onCancel,
  onSave,
  onDelete,
  onPhotoFile,
  onRemovePhoto,
  onToggleTag,
  onQuickPhotoFile,
  photoCleared,
  showDivider,
}: {
  item: LifeHighlightItemRow;
  index: number;
  sealed: boolean;
  isEditing: boolean;
  draft: HighlightComposeDraft;
  onDraftChange: (patch: Partial<HighlightComposeDraft>) => void;
  pendingPhotoPreview: string | null;
  saving: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
  onDelete: () => void;
  onPhotoFile: (file: File, context: "edit" | "quick") => void;
  onRemovePhoto: () => void;
  onToggleTag: (tag: string) => void;
  onQuickPhotoFile: (file: File) => void;
  photoCleared: boolean;
  showDivider: boolean;
}) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const photoPickContextRef = useRef<"edit" | "quick">("edit");
  const hasPhoto = Boolean(item.photo_url);
  const displayPhoto = isEditing
    ? pendingPhotoPreview ||
      (draft.photo_url.trim() ? draft.photo_url : photoCleared ? null : item.photo_url)
    : item.photo_url;
  const photoSpread = Boolean(!isEditing && hasPhoto);
  const imageOnRight = index % 2 === 1;

  const actionButtons = !sealed ? (
    <div className="absolute top-0 right-0 z-10 flex items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 [@media(hover:none)]:opacity-90">
      {!isEditing ? (
        <>
          <button
            type="button"
            onClick={onEdit}
            className="rounded-lg p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
            aria-label="Edit highlight"
          >
            <Pencil className="size-3.5" />
          </button>
          {!hasPhoto ? (
            <button
              type="button"
              onClick={() => {
                photoPickContextRef.current = "quick";
                photoInputRef.current?.click();
              }}
              className="rounded-lg px-2 py-2 text-[11px] font-medium tracking-wide text-stone-400 uppercase hover:bg-stone-100 hover:text-stone-700"
            >
              + Photo
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void onDelete()}
            className="rounded-lg p-2 text-stone-400 hover:bg-red-50 hover:text-red-700"
            aria-label="Delete highlight"
          >
            <Trash2 className="size-3.5" />
          </button>
        </>
      ) : null}
    </div>
  ) : null;

  const dateEyebrow = item.moment_date ? (
    <p className="font-mono text-[10px] tracking-[0.2em] text-stone-500 uppercase">
      {formatMomentDateEyebrow(item.moment_date)}
    </p>
  ) : null;

  const photoBlock =
    displayPhoto && !isEditing ? (
      <PolaroidPhoto
        src={displayPhoto}
        alt=""
        className={photoSpread ? "max-w-[280px] w-full shrink-0" : "mx-auto max-w-md"}
      />
    ) : null;

  const readContent = (
    <div
      className={
        photoSpread && hasPhoto
          ? "min-w-0 flex-1 space-y-3"
          : "mx-auto max-w-xl space-y-3 text-center"
      }
    >
      {dateEyebrow}
      <h3 className="font-serif text-2xl font-medium tracking-tight text-pretty text-stone-900 sm:text-[1.65rem]">
        {item.title}
      </h3>
      {item.moment_date ? (
        <time
          dateTime={item.moment_date}
          className="sr-only"
        >
          {formatMomentDateLong(item.moment_date)}
        </time>
      ) : null}
      {item.story ? (
        <p className="text-sm leading-[1.75] text-pretty text-stone-700 sm:text-[0.95rem]">
          {item.story}
        </p>
      ) : null}
      {item.tags.length ? (
        <div
          className={`flex flex-wrap gap-1.5 ${photoSpread && hasPhoto ? "" : "justify-center"}`}
        >
          {item.tags.map((tag) => (
            <TagPill key={tag} label={tag} />
          ))}
        </div>
      ) : null}
      {!sealed && !hasPhoto ? (
        <button
          type="button"
          onClick={() => {
            photoPickContextRef.current = "quick";
            photoInputRef.current?.click();
          }}
          className="inline-flex items-center gap-1 text-xs text-stone-400 opacity-90 transition hover:text-stone-600 sm:opacity-0 sm:group-hover:opacity-90"
        >
          <ImagePlus className="size-3.5" />
          Add photo
        </button>
      ) : null}
    </div>
  );

  const editForm = (
    <div className="mx-auto max-w-xl space-y-4 rounded-xl border border-stone-200/80 bg-white/90 p-5 shadow-sm">
      <input
        value={draft.title}
        onChange={(event) => onDraftChange({ title: event.target.value })}
        placeholder="Title of this moment"
        className="w-full border-0 border-b border-stone-200 bg-transparent pb-2 font-serif text-xl font-medium text-stone-900 outline-none focus:border-stone-400"
        required
      />
      <input
        type="date"
        value={draft.moment_date}
        onChange={(event) => onDraftChange({ moment_date: event.target.value })}
        className="rounded-lg border border-stone-200 px-3 py-1.5 text-sm text-stone-700"
      />
      <textarea
        value={draft.story}
        onChange={(event) => onDraftChange({ story: event.target.value })}
        placeholder="Story or note"
        rows={4}
        className="w-full resize-none border-0 bg-transparent text-sm leading-relaxed text-stone-700 outline-none"
      />
      <div className="space-y-2 border-t border-stone-100 pt-3">
        <p className="font-mono text-[10px] tracking-[0.16em] text-stone-500 uppercase">
          Photo
        </p>
        {displayPhoto ? (
          <PolaroidPhoto src={displayPhoto} alt="" className="max-w-xs" />
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              photoPickContextRef.current = "edit";
              photoInputRef.current?.click();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-600 hover:border-stone-400 hover:bg-stone-50"
          >
            <ImagePlus className="size-3.5" />
            Upload photo
          </button>
          <input
            value={draft.photo_url}
            onChange={(event) => onDraftChange({ photo_url: event.target.value })}
            placeholder="Or paste image URL"
            className="min-w-0 flex-1 rounded-lg border border-stone-200 px-3 py-1.5 text-xs"
          />
          {displayPhoto ? (
            <button
              type="button"
              onClick={onRemovePhoto}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-stone-500 hover:bg-stone-100 hover:text-red-700"
            >
              Remove photo
            </button>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5 border-t border-stone-100 pt-3">
        {HIGHLIGHT_TAG_PRESETS.map((tag) => (
          <TagPill
            key={tag}
            label={tag}
            active={draft.tags.includes(tag)}
            onClick={() => onToggleTag(tag)}
          />
        ))}
        <input
          value={draft.customTag}
          onChange={(event) => onDraftChange({ customTag: event.target.value })}
          placeholder="Custom tag"
          className="w-28 rounded-full border border-stone-200 px-2 py-0.5 text-xs"
        />
      </div>
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          disabled={saving}
          onClick={() => void onSave()}
          className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800 disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-4 py-2 text-sm font-medium text-stone-600 hover:bg-stone-50"
        >
          <X className="size-3.5" /> Cancel
        </button>
      </div>
    </div>
  );

  return (
    <article className="group relative">
      {showDivider ? (
        <div
          className="flex items-center justify-center gap-3 py-8 text-stone-300"
          aria-hidden
        >
          <span className="h-px w-12 bg-stone-200/90" />
          <span className="font-serif text-lg leading-none text-stone-300">·</span>
          <span className="h-px w-12 bg-stone-200/90" />
        </div>
      ) : null}

      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          const context = photoPickContextRef.current;
          if (context === "quick") {
            onQuickPhotoFile(file);
          } else {
            onPhotoFile(file, "edit");
          }
          event.target.value = "";
        }}
      />

      <div className="relative px-1 sm:px-4">
        {actionButtons}

        {isEditing ? (
          editForm
        ) : photoSpread && hasPhoto ? (
          <div
            className={`mx-auto flex max-w-4xl flex-col gap-8 md:flex-row md:items-start md:gap-12 ${
              imageOnRight ? "md:flex-row-reverse" : ""
            }`}
          >
            {photoBlock}
            {readContent}
          </div>
        ) : (
          readContent
        )}
      </div>
    </article>
  );
}

export function HighlightsDashboard({
  initialEditions,
  initialSnapshot,
}: {
  initialEditions: LifeHighlightEditionRow[];
  initialSnapshot: HighlightsEditionSnapshot | null;
}) {
  const supabase = createBrowserClientInstance();
  const heroInputRef = useRef<HTMLInputElement>(null);
  const newHighlightPhotoInputRef = useRef<HTMLInputElement>(null);
  const [editions, setEditions] = useState(initialEditions);
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [editionMenuOpen, setEditionMenuOpen] = useState(false);
  const [loadingEdition, setLoadingEdition] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [newHighlightOpen, setNewHighlightOpen] = useState(false);
  const [highlightDraft, setHighlightDraft] = useState<HighlightComposeDraft>({
    title: "",
    moment_date: "",
    story: "",
    photo_url: "",
    tags: [],
    customTag: "",
  });
  const [newHighlightPhotoFile, setNewHighlightPhotoFile] = useState<File | null>(null);
  const [newHighlightPhotoPreview, setNewHighlightPhotoPreview] = useState<string | null>(
    null,
  );
  const [editingHighlightId, setEditingHighlightId] = useState<string | null>(null);
  const [highlightEditDraft, setHighlightEditDraft] = useState<HighlightComposeDraft | null>(
    null,
  );
  const [editPendingPhotoFile, setEditPendingPhotoFile] = useState<File | null>(null);
  const [editPhotoPreview, setEditPhotoPreview] = useState<string | null>(null);
  const [editPhotoCleared, setEditPhotoCleared] = useState(false);
  const [highlightSaving, setHighlightSaving] = useState(false);
  const [releaseDraft, setReleaseDraft] = useState("");
  const [keepDraft, setKeepDraft] = useState("");

  const edition = snapshot?.edition;
  const sealed = edition?.is_sealed ?? false;
  const items = snapshot?.items ?? [];
  const releaseKeep = snapshot?.releaseKeep ?? [];
  const releaseItems = releaseKeep.filter((row) => row.kind === "release");
  const keepItems = releaseKeep.filter((row) => row.kind === "keep");

  const nextMonth = useMemo(() => nextMonthEditionTarget(editions), [editions]);
  const nextMonthLabel = monthEditionLabel(nextMonth.year, nextMonth.month);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 3600);
  }, []);

  const clearHighlightEditState = useCallback(() => {
    setEditingHighlightId(null);
    setHighlightEditDraft(null);
    setEditPendingPhotoFile(null);
    setEditPhotoCleared(false);
    setEditPhotoPreview((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  const clearNewHighlightPhotoDraft = useCallback(() => {
    setNewHighlightPhotoFile(null);
    setNewHighlightPhotoPreview((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (newHighlightPhotoPreview?.startsWith("blob:")) {
        URL.revokeObjectURL(newHighlightPhotoPreview);
      }
      if (editPhotoPreview?.startsWith("blob:")) {
        URL.revokeObjectURL(editPhotoPreview);
      }
    };
  }, [newHighlightPhotoPreview, editPhotoPreview]);

  const uploadHighlightPhoto = useCallback(
    async (file: File) => {
      const safeName = `${sanitizeImageFilename(file.name)}.webp`;
      const normalized = new File([file], safeName, { type: file.type });
      const compressed = await imageCompression(normalized, IMAGE_COMPRESSION_OPTS);
      const uploadFile = new File([compressed], safeName, {
        type: compressed.type || "image/webp",
      });
      const auth = await requireAuthUser(supabase);
      if (!auth.user) return null;
      const upload = await uploadLifeMemoryImageFromFile(
        supabase,
        auth.user.id,
        uploadFile,
      );
      if (!upload.publicUrl) {
        showToast("Could not upload that photo.");
        return null;
      }
      return upload.publicUrl;
    },
    [supabase, showToast],
  );

  const loadEdition = useCallback(
    async (editionId: string) => {
      setLoadingEdition(true);
      const result = await fetchHighlightsEditionSnapshot(supabase, editionId);
      setLoadingEdition(false);
      if (result.error || !result.data) {
        showToast(formatSupabaseError(result.error ?? "Could not load edition."));
        return;
      }
      setSnapshot(result.data);
      setEditionMenuOpen(false);
      setNewHighlightOpen(false);
      clearHighlightEditState();
      clearNewHighlightPhotoDraft();
    },
    [supabase, showToast, clearHighlightEditState, clearNewHighlightPhotoDraft],
  );

  async function patchEdition(
    patch: Parameters<typeof updateLifeHighlightEdition>[2],
  ) {
    if (!edition || sealed) return;
    const result = await updateLifeHighlightEdition(supabase, edition.id, patch);
    if (result.error || !result.data) {
      showToast(formatSupabaseError(result.error ?? "Could not save."));
      return;
    }
    setSnapshot((current) =>
      current ? { ...current, edition: result.data! } : current,
    );
    setEditions((current) =>
      current.map((row) => (row.id === result.data!.id ? result.data! : row)),
    );
  }

  async function uploadHeroPhoto(file: File) {
    if (!edition || sealed) return;
    const publicUrl = await uploadHighlightPhoto(file);
    if (!publicUrl) return;
    await patchEdition({ hero_photo_url: publicUrl });
  }

  async function handleCreateMonthEdition() {
    const result = await createMonthHighlightEdition(
      supabase,
      nextMonth.year,
      nextMonth.month,
    );
    if (result.error || !result.data) {
      showToast(formatSupabaseError(result.error ?? "Could not create edition."));
      return;
    }
    setEditions((current) => [result.data!, ...current]);
    await loadEdition(result.data.id);
    showToast(`${nextMonthLabel} edition ready.`);
  }

  function toggleTag(tag: string) {
    setHighlightDraft((current) => {
      const has = current.tags.includes(tag);
      return {
        ...current,
        tags: has
          ? current.tags.filter((t) => t !== tag)
          : [...current.tags, tag],
      };
    });
  }

  async function saveNewHighlight(event: React.FormEvent) {
    event.preventDefault();
    if (!edition || sealed) return;
    setHighlightSaving(true);
    try {
      const extraTag = highlightDraft.customTag.trim();
      const tags = [
        ...highlightDraft.tags,
        ...(extraTag && !highlightDraft.tags.includes(extraTag) ? [extraTag] : []),
      ];
      let photoUrl = highlightDraft.photo_url.trim() || null;
      if (newHighlightPhotoFile) {
        const uploaded = await uploadHighlightPhoto(newHighlightPhotoFile);
        if (!uploaded && !photoUrl) {
          return;
        }
        if (uploaded) photoUrl = uploaded;
      }
      const result = await createLifeHighlightItem(supabase, edition.id, {
        title: highlightDraft.title,
        moment_date: highlightDraft.moment_date || null,
        story: highlightDraft.story,
        photo_url: photoUrl,
        tags,
      });
      if (result.error || !result.data) {
        showToast(formatSupabaseError(result.error ?? "Could not add highlight."));
        return;
      }
      setSnapshot((current) =>
        current
          ? { ...current, items: [...current.items, result.data!] }
          : current,
      );
      setHighlightDraft({
        title: "",
        moment_date: "",
        story: "",
        photo_url: "",
        tags: [],
        customTag: "",
      });
      clearNewHighlightPhotoDraft();
      setNewHighlightOpen(false);
      showToast("Highlight saved.");
    } finally {
      setHighlightSaving(false);
    }
  }

  async function removeHighlight(item: LifeHighlightItemRow) {
    if (!window.confirm("Remove this highlight?")) return;
    const { error } = await deleteLifeHighlightItem(supabase, item.id);
    if (error) {
      showToast(formatSupabaseError(error));
      return;
    }
    setSnapshot((current) =>
      current
        ? { ...current, items: current.items.filter((row) => row.id !== item.id) }
        : current,
    );
    if (editingHighlightId === item.id) clearHighlightEditState();
  }

  async function saveHighlightItem(
    item: LifeHighlightItemRow,
    patch: {
      title?: string;
      moment_date?: string | null;
      story?: string;
      photo_url?: string | null;
      tags?: string[];
    },
  ) {
    if (sealed) return false;
    const result = await updateLifeHighlightItem(supabase, item.id, {
      title: patch.title ?? item.title,
      moment_date: patch.moment_date !== undefined ? patch.moment_date : item.moment_date,
      story: patch.story ?? item.story,
      photo_url: patch.photo_url !== undefined ? patch.photo_url : item.photo_url,
      tags: patch.tags ?? item.tags,
    });
    if (result.error || !result.data) {
      showToast(formatSupabaseError(result.error ?? "Could not update."));
      return false;
    }
    setSnapshot((current) =>
      current
        ? {
            ...current,
            items: current.items.map((row) =>
              row.id === item.id ? result.data! : row,
            ),
          }
        : current,
    );
    return true;
  }

  function startHighlightEdit(item: LifeHighlightItemRow) {
    if (sealed) return;
    setEditingHighlightId(item.id);
    setHighlightEditDraft(highlightItemToDraft(item));
    setEditPendingPhotoFile(null);
    setEditPhotoCleared(false);
    setEditPhotoPreview((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return null;
    });
  }

  function handleEditPhotoPick(file: File) {
    if (sealed) return;
    setEditPhotoCleared(false);
    setEditPendingPhotoFile(file);
    setEditPhotoPreview((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setHighlightEditDraft((current) =>
      current ? { ...current, photo_url: "" } : current,
    );
  }

  function removeEditPhoto() {
    setEditPendingPhotoFile(null);
    setEditPhotoCleared(true);
    setEditPhotoPreview((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return null;
    });
    setHighlightEditDraft((current) =>
      current ? { ...current, photo_url: "" } : current,
    );
  }

  function toggleEditTag(tag: string) {
    setHighlightEditDraft((current) => {
      if (!current) return current;
      const has = current.tags.includes(tag);
      return {
        ...current,
        tags: has ? current.tags.filter((t) => t !== tag) : [...current.tags, tag],
      };
    });
  }

  async function commitHighlightEdit(item: LifeHighlightItemRow) {
    if (!highlightEditDraft || sealed) return;
    setHighlightSaving(true);
    try {
      const extraTag = highlightEditDraft.customTag.trim();
      const tags = [
        ...highlightEditDraft.tags,
        ...(extraTag && !highlightEditDraft.tags.includes(extraTag)
          ? [extraTag]
          : []),
      ];
      let photoUrl: string | null = item.photo_url;
      if (editPhotoCleared) {
        photoUrl = null;
      } else if (highlightEditDraft.photo_url.trim()) {
        photoUrl = highlightEditDraft.photo_url.trim();
      }
      if (editPendingPhotoFile) {
        const uploaded = await uploadHighlightPhoto(editPendingPhotoFile);
        if (!uploaded && !photoUrl) return;
        if (uploaded) photoUrl = uploaded;
      }
      const saved = await saveHighlightItem(item, {
        title: highlightEditDraft.title,
        moment_date: highlightEditDraft.moment_date || null,
        story: highlightEditDraft.story,
        photo_url: photoUrl,
        tags,
      });
      if (saved) {
        clearHighlightEditState();
        showToast("Highlight updated.");
      }
    } finally {
      setHighlightSaving(false);
    }
  }

  async function quickAddHighlightPhoto(item: LifeHighlightItemRow, file: File) {
    if (sealed) return;
    setHighlightSaving(true);
    try {
      const uploaded = await uploadHighlightPhoto(file);
      if (!uploaded) return;
      const saved = await saveHighlightItem(item, { photo_url: uploaded });
      if (saved) showToast("Photo added.");
    } finally {
      setHighlightSaving(false);
    }
  }

  function handleNewHighlightPhoto(file: File) {
    setNewHighlightPhotoFile(file);
    setNewHighlightPhotoPreview((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setHighlightDraft((d) => ({ ...d, photo_url: "" }));
  }

  async function addReleaseKeep(kind: "release" | "keep", body: string, clear: () => void) {
    if (!edition || sealed) return;
    const result = await createLifeReleaseKeepItem(supabase, edition.id, kind, body);
    if (result.error || !result.data) {
      showToast(formatSupabaseError(result.error ?? "Could not add."));
      return;
    }
    setSnapshot((current) =>
      current
        ? { ...current, releaseKeep: [...current.releaseKeep, result.data!] }
        : current,
    );
    clear();
  }

  async function saveReleaseKeepLine(row: LifeReleaseKeepItemRow, body: string) {
    if (sealed) return;
    const result = await updateLifeReleaseKeepItem(supabase, row.id, body);
    if (result.error || !result.data) {
      showToast(formatSupabaseError(result.error ?? "Could not save."));
      return;
    }
    setSnapshot((current) =>
      current
        ? {
            ...current,
            releaseKeep: current.releaseKeep.map((item) =>
              item.id === row.id ? result.data! : item,
            ),
          }
        : current,
    );
  }

  async function removeReleaseKeep(row: LifeReleaseKeepItemRow) {
    const { error } = await deleteLifeReleaseKeepItem(supabase, row.id);
    if (error) {
      showToast(formatSupabaseError(error));
      return;
    }
    setSnapshot((current) =>
      current
        ? {
            ...current,
            releaseKeep: current.releaseKeep.filter((item) => item.id !== row.id),
          }
        : current,
    );
  }

  function setPromptAnswerLocal(promptId: string, answer: string) {
    setSnapshot((current) => {
      if (!current) return current;
      const reflection_prompts: HighlightReflectionPrompt[] =
        current.edition.reflection_prompts.map((p) =>
          p.id === promptId ? { ...p, answer } : p,
        );
      return {
        ...current,
        edition: { ...current.edition, reflection_prompts },
      };
    });
  }

  function savePromptAnswer(promptId: string, answer: string) {
    if (!edition) return;
    const reflection_prompts = edition.reflection_prompts.map((p) =>
      p.id === promptId ? { ...p, answer } : p,
    );
    void patchEdition({ reflection_prompts });
  }

  if (!edition) {
    return (
      <main className="mx-auto w-full max-w-5xl flex-1 bg-[#FAF8F5] px-4 py-10">
        <p className="text-sm text-stone-600">Loading your highlight editions…</p>
      </main>
    );
  }

  const editionLabel = formatEditionLabel(edition);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 bg-[#FAF8F5] px-4 py-8 pb-28 sm:px-6 sm:py-10">
      <header className="mb-8 border-b border-stone-200 pb-6">
        <p className="font-mono text-[10px] tracking-[0.22em] text-stone-500 uppercase">
          Journal & Moments
        </p>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-serif text-4xl font-medium tracking-tight text-stone-900 sm:text-5xl">
              Highlights
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-stone-600">
              Edition-based reflections — best moments, prompts, and what you release or carry forward.
            </p>
          </div>
          <div className="relative">
            <button
              type="button"
              disabled={loadingEdition}
              onClick={() => setEditionMenuOpen((open) => !open)}
              className="inline-flex min-w-[12rem] items-center justify-between gap-2 rounded-full border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-800 shadow-sm hover:bg-stone-50"
            >
              <span className="truncate">{editionLabel}</span>
              <ChevronDown className="size-4 shrink-0 text-stone-500" />
            </button>
            {editionMenuOpen ? (
              <div className="absolute right-0 z-20 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-stone-200 bg-white py-1 shadow-lg">
                <p className="px-3 py-2 font-mono text-[10px] tracking-[0.18em] text-stone-500 uppercase">
                  Editions
                </p>
                <ul className="max-h-64 overflow-y-auto">
                  {editions.map((row) => (
                    <li key={row.id}>
                      <button
                        type="button"
                        onClick={() => void loadEdition(row.id)}
                        className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-stone-50 ${
                          row.id === edition.id ? "bg-stone-50 font-medium text-stone-900" : "text-stone-700"
                        }`}
                      >
                        {formatEditionLabel(row)}
                        {row.is_sealed ? (
                          <Lock className="ml-auto size-3.5 text-stone-400" aria-hidden />
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => void handleCreateMonthEdition()}
                  className="flex w-full items-center gap-2 border-t border-stone-100 px-3 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
                >
                  <Plus className="size-4" />
                  New month — {nextMonthLabel}
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-stone-200 bg-white px-3 py-1 font-mono text-[10px] tracking-wide text-stone-600 uppercase">
            Edition #{edition.edition_number}
          </span>
          {edition.is_sealed ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs text-amber-900">
              <Archive className="size-3.5" /> Archived snapshot
            </span>
          ) : null}
          <button
            type="button"
            onClick={() =>
              void patchEdition({
                is_sealed: !edition.is_sealed,
              })
            }
            className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white/80 px-3 py-1 text-xs font-medium text-stone-600 hover:bg-stone-50"
          >
            {edition.is_sealed ? (
              <>
                <Unlock className="size-3.5" /> Unseal edition
              </>
            ) : (
              <>
                <Lock className="size-3.5" /> Seal for {edition.year + 1}
              </>
            )}
          </button>
        </div>
      </header>

      <section className="mb-10 rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs sm:p-7">
        <p className="font-mono text-[10px] tracking-[0.2em] text-stone-500 uppercase">
          {editionLabel}
        </p>
        <input
          value={edition.mood_headline ?? ""}
          disabled={sealed}
          onChange={(event) =>
            setSnapshot((current) =>
              current
                ? {
                    ...current,
                    edition: {
                      ...current.edition,
                      mood_headline: event.target.value,
                    },
                  }
                : current,
            )
          }
          onBlur={() => void patchEdition({ mood_headline: edition.mood_headline })}
          placeholder="A mood word or short headline for this edition…"
          className="mt-2 w-full border-0 bg-transparent font-serif text-2xl font-medium text-stone-900 outline-none placeholder:text-stone-400 disabled:opacity-70 sm:text-3xl"
        />
        <textarea
          value={edition.hero_note ?? ""}
          disabled={sealed}
          onChange={(event) =>
            setSnapshot((current) =>
              current
                ? {
                    ...current,
                    edition: { ...current.edition, hero_note: event.target.value },
                  }
                : current,
            )
          }
          onBlur={() => void patchEdition({ hero_note: edition.hero_note })}
          placeholder="Optional hero note for this chapter…"
          rows={2}
          className="mt-3 w-full resize-y border-0 bg-transparent text-sm leading-relaxed text-stone-700 outline-none placeholder:text-stone-400 disabled:opacity-70"
        />
        <div className="mt-4 flex flex-wrap items-start gap-4">
          {edition.hero_photo_url ? (
            <div className="relative h-36 w-28 shrink-0 overflow-hidden border border-stone-200 bg-stone-100">
              <Image
                src={edition.hero_photo_url}
                alt=""
                fill
                unoptimized
                className="object-cover"
                sizes="112px"
              />
            </div>
          ) : null}
          {!sealed ? (
            <>
              <input
                ref={heroInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void uploadHeroPhoto(file);
                  event.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => heroInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-stone-300 px-3 py-2 text-xs font-medium text-stone-600 hover:border-stone-400 hover:bg-stone-50"
              >
                <ImagePlus className="size-4" />
                {edition.hero_photo_url ? "Replace hero photo" : "Add hero photo"}
              </button>
            </>
          ) : null}
        </div>
      </section>

      <section className="mb-10" aria-labelledby="highlights-cards-heading">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-3 border-b border-stone-200/80 pb-4">
          <div className="text-center sm:text-left">
            <h2
              id="highlights-cards-heading"
              className="font-serif text-2xl font-medium tracking-tight text-stone-900"
            >
              Moments
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              A keepsake spread of the best moments in this edition.
            </p>
          </div>
          {!sealed ? (
            <button
              type="button"
              onClick={() => setNewHighlightOpen((open) => !open)}
              className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800"
            >
              <Plus className="size-4" /> Add highlight
            </button>
          ) : null}
        </div>

        {newHighlightOpen && !sealed ? (
          <form
            onSubmit={(event) => void saveNewHighlight(event)}
            className="mx-auto mb-12 max-w-xl space-y-4 rounded-xl border border-stone-200/80 bg-white/90 p-6 shadow-sm"
          >
            <p className="font-mono text-[10px] tracking-[0.2em] text-stone-500 uppercase">
              New moment
            </p>
            <input
              value={highlightDraft.title}
              onChange={(event) =>
                setHighlightDraft((d) => ({ ...d, title: event.target.value }))
              }
              placeholder="Title of this moment"
              className="w-full border-0 border-b border-stone-200 bg-transparent pb-2 font-serif text-2xl font-medium text-stone-900 outline-none focus:border-stone-400"
              required
            />
            <input
              type="date"
              value={highlightDraft.moment_date}
              onChange={(event) =>
                setHighlightDraft((d) => ({ ...d, moment_date: event.target.value }))
              }
              className="rounded-lg border border-stone-200 px-3 py-1.5 text-sm text-stone-700"
            />
            <textarea
              value={highlightDraft.story}
              onChange={(event) =>
                setHighlightDraft((d) => ({ ...d, story: event.target.value }))
              }
              placeholder="Story or note"
              rows={4}
              className="w-full resize-none border-0 bg-transparent text-sm leading-relaxed text-stone-700 outline-none"
            />
            <div className="space-y-2 border-t border-stone-100 pt-3">
              <p className="font-mono text-[10px] tracking-[0.16em] text-stone-500 uppercase">
                Photo (optional)
              </p>
              {newHighlightPhotoPreview || highlightDraft.photo_url ? (
                <PolaroidPhoto
                  src={newHighlightPhotoPreview ?? highlightDraft.photo_url}
                  alt=""
                  className="max-w-xs"
                />
              ) : null}
              <input
                ref={newHighlightPhotoInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) handleNewHighlightPhoto(file);
                  event.target.value = "";
                }}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => newHighlightPhotoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-600 hover:border-stone-400 hover:bg-stone-50"
                >
                  <ImagePlus className="size-3.5" />
                  Upload photo
                </button>
                <input
                  value={highlightDraft.photo_url}
                  onChange={(event) => {
                    clearNewHighlightPhotoDraft();
                    setHighlightDraft((d) => ({ ...d, photo_url: event.target.value }));
                  }}
                  placeholder="Or paste image URL"
                  className="min-w-0 flex-1 rounded-lg border border-stone-200 px-3 py-1.5 text-xs"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 border-t border-stone-100 pt-3">
              {HIGHLIGHT_TAG_PRESETS.map((tag) => (
                <TagPill
                  key={tag}
                  label={tag}
                  active={highlightDraft.tags.includes(tag)}
                  onClick={() => toggleTag(tag)}
                />
              ))}
              <input
                value={highlightDraft.customTag}
                onChange={(event) =>
                  setHighlightDraft((d) => ({ ...d, customTag: event.target.value }))
                }
                placeholder="Custom tag"
                className="w-28 rounded-full border border-stone-200 px-2 py-0.5 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={highlightSaving}
              className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {highlightSaving ? "Saving…" : "Save highlight"}
            </button>
          </form>
        ) : null}

        {items.length === 0 ? (
          <div className="mx-auto max-w-md rounded-xl border border-dashed border-stone-300/90 bg-white/40 px-6 py-14 text-center">
            <p className="font-serif text-xl text-stone-700">This chapter is waiting for its first moment.</p>
            <p className="mt-2 text-sm text-stone-500">Add a highlight when something worth remembering happens.</p>
          </div>
        ) : (
          <div className="relative mx-auto max-w-4xl">
            <div
              className="pointer-events-none absolute top-6 bottom-6 left-1/2 hidden w-px -translate-x-1/2 bg-gradient-to-b from-transparent via-stone-200/90 to-transparent md:block"
              aria-hidden
            />
            <div className="relative space-y-2 pb-4">
              {items.map((item, index) => {
                const isEditing = editingHighlightId === item.id;
                const draft =
                  isEditing && highlightEditDraft
                    ? highlightEditDraft
                    : highlightItemToDraft(item);
                return (
                  <HighlightMemoryEntry
                    key={item.id}
                    item={item}
                    index={index}
                    sealed={sealed}
                    isEditing={isEditing}
                    draft={draft}
                    onDraftChange={(patch) =>
                      setHighlightEditDraft((current) =>
                        current ? { ...current, ...patch } : current,
                      )
                    }
                    pendingPhotoPreview={isEditing ? editPhotoPreview : null}
                    saving={highlightSaving}
                    onEdit={() => startHighlightEdit(item)}
                    onCancel={clearHighlightEditState}
                    onSave={() => void commitHighlightEdit(item)}
                    onDelete={() => void removeHighlight(item)}
                    onPhotoFile={(file) => handleEditPhotoPick(file)}
                    onRemovePhoto={removeEditPhoto}
                    onToggleTag={toggleEditTag}
                    onQuickPhotoFile={(file) => void quickAddHighlightPhoto(item, file)}
                    photoCleared={isEditing && editPhotoCleared}
                    showDivider={index > 0}
                  />
                );
              })}
            </div>
          </div>
        )}
      </section>

      <section className="mb-10 grid gap-4 md:grid-cols-2" aria-labelledby="release-keep-heading">
        <h2 id="release-keep-heading" className="sr-only">
          Release and keep
        </h2>
        <div className="rounded-2xl border border-stone-300/80 bg-[#E8E2DA] p-5 sm:p-6">
          <h3 className="font-serif text-xl font-medium text-stone-800">Letting Go (Release)</h3>
          <p className="mt-1 text-sm text-stone-600">What you are ready to set down.</p>
          <ul className="mt-4 space-y-2">
            {releaseItems.map((row) => (
              <li key={row.id} className="flex gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-stone-500" aria-hidden />
                <input
                  defaultValue={row.body}
                  disabled={sealed}
                  onBlur={(event) => {
                    if (event.target.value !== row.body) {
                      void saveReleaseKeepLine(row, event.target.value);
                    }
                  }}
                  className="min-w-0 flex-1 border-0 bg-transparent text-sm text-stone-800 outline-none disabled:opacity-80"
                />
                {!sealed ? (
                  <button
                    type="button"
                    onClick={() => void removeReleaseKeep(row)}
                    className="text-stone-400 hover:text-red-700"
                    aria-label="Remove"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          {!sealed ? (
            <form
              className="mt-3 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void addReleaseKeep("release", releaseDraft, () => setReleaseDraft(""));
              }}
            >
              <input
                value={releaseDraft}
                onChange={(event) => setReleaseDraft(event.target.value)}
                placeholder="Add something to release…"
                className="min-w-0 flex-1 rounded-xl border border-stone-300/60 bg-white/70 px-3 py-2 text-sm"
              />
              <button type="submit" className="rounded-xl bg-stone-700 px-3 py-2 text-sm text-white">
                Add
              </button>
            </form>
          ) : null}
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
          <h3 className="font-serif text-xl font-medium text-stone-900">Carrying Forward (Keep)</h3>
          <p className="mt-1 text-sm text-stone-600">Threads you want in the next chapter.</p>
          <ul className="mt-4 space-y-2">
            {keepItems.map((row) => (
              <li key={row.id} className="flex gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-stone-900" aria-hidden />
                <input
                  defaultValue={row.body}
                  disabled={sealed}
                  onBlur={(event) => {
                    if (event.target.value !== row.body) {
                      void saveReleaseKeepLine(row, event.target.value);
                    }
                  }}
                  className="min-w-0 flex-1 border-0 bg-transparent text-sm text-stone-800 outline-none disabled:opacity-80"
                />
                {!sealed ? (
                  <button
                    type="button"
                    onClick={() => void removeReleaseKeep(row)}
                    className="text-stone-400 hover:text-red-700"
                    aria-label="Remove"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          {!sealed ? (
            <form
              className="mt-3 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void addReleaseKeep("keep", keepDraft, () => setKeepDraft(""));
              }}
            >
              <input
                value={keepDraft}
                onChange={(event) => setKeepDraft(event.target.value)}
                placeholder="Add something to keep…"
                className="min-w-0 flex-1 rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
              <button type="submit" className="rounded-xl bg-stone-900 px-3 py-2 text-sm text-white">
                Add
              </button>
            </form>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="reflection-prompts-heading">
        <h2
          id="reflection-prompts-heading"
          className="mb-4 font-serif text-2xl font-medium tracking-tight text-stone-900"
        >
          Reflection prompts
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {edition.reflection_prompts.map((prompt) => (
            <div
              key={prompt.id}
              className="rounded-2xl border border-stone-200/90 bg-white/80 p-4 shadow-xs"
            >
              <p className="font-serif text-base text-stone-800">{prompt.prompt}</p>
              <textarea
                value={prompt.answer}
                disabled={sealed}
                onChange={(event) => setPromptAnswerLocal(prompt.id, event.target.value)}
                onBlur={(event) => savePromptAnswer(prompt.id, event.target.value)}
                rows={4}
                placeholder="Your words…"
                className="mt-3 w-full resize-y border-0 bg-transparent text-sm leading-relaxed text-stone-700 outline-none placeholder:text-stone-400 disabled:opacity-70"
              />
            </div>
          ))}
        </div>
      </section>

      {toast ? (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-[90] max-w-sm -translate-x-1/2 rounded-xl border border-stone-700 bg-stone-900 px-4 py-3 text-center text-sm text-white"
        >
          {toast}
        </div>
      ) : null}
    </main>
  );
}