"use client";

import { ImagePlus, Plus, Save, Trash2, Upload, X } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  useCallback,
  type DragEvent,
  type FormEvent,
} from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { uploadInventoryImage } from "@/lib/supabase/storage/inventory";
import type {
  InventoryCollection,
  InventoryCustomFieldDef,
  InventoryItem,
  InventoryStatus,
} from "@/lib/supabase/types/inventory";

export function InventoryItemModal({
  collection,
  item,
  onClose,
  onSave,
  onDelete,
  onAddField,
}: {
  collection: InventoryCollection;
  item: InventoryItem | null;
  onClose: () => void;
  onSave: (values: {
    name: string;
    status: InventoryStatus;
    image_url: string | null;
    tags: string[];
    notes: string;
    custom_fields: Record<string, string>;
  }) => Promise<void>;
  onDelete?: () => Promise<void>;
  onAddField: (label: string) => Promise<InventoryCustomFieldDef | null>;
}) {
  const [name, setName] = useState(item?.name ?? "");
  const [status, setStatus] = useState<InventoryStatus>(item?.status ?? "owned");
  const [imageUrl, setImageUrl] = useState(item?.image_url ?? "");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [tags, setTags] = useState(item?.tags.join(", ") ?? "");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [customFields, setCustomFields] = useState<Record<string, string>>(
    item?.custom_fields ?? {},
  );
  const [fields, setFields] = useState(collection.custom_field_defs);
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const setPhoto = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file.");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setImageUrl("");
    setError(null);
  }, [previewUrl]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && (event.key.toLowerCase() === "s" || event.key === "Enter")) {
        event.preventDefault();
        formRef.current?.requestSubmit();
      }
    }
    function onPaste(event: ClipboardEvent) {
      const clipboard = event.clipboardData;
      const file =
        Array.from(clipboard?.files ?? []).find((entry) =>
          entry.type.startsWith("image/"),
        ) ??
        Array.from(clipboard?.items ?? [])
          .find((entry) => entry.type.startsWith("image/"))
          ?.getAsFile();
      if (file) {
        event.preventDefault();
        setPhoto(file);
      }
    }
    window.addEventListener("keydown", onKeyDown, { capture: true });
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      window.removeEventListener("paste", onPaste);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl, setPhoto]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Name is required.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let finalImageUrl = imageUrl.trim() || null;
      if (imageFile) {
        const supabase = createBrowserClientInstance();
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!user) throw new Error("You must be signed in to upload a photo.");
        const upload = await uploadInventoryImage(supabase, user.id, imageFile);
        if (upload.error) throw upload.error;
        finalImageUrl = upload.data?.imageUrl ?? null;
      }
      await onSave({
        name: name.trim(),
        status,
        image_url: finalImageUrl,
        tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean),
        notes: notes.trim(),
        custom_fields: customFields,
      });
    } catch (saveError) {
      setError(formatSupabaseError(saveError));
    } finally {
      setBusy(false);
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    const file = Array.from(event.dataTransfer.files).find((entry) =>
      entry.type.startsWith("image/"),
    );
    if (file) setPhoto(file);
  }

  async function addField() {
    const label = newFieldLabel.trim();
    if (!label) return;
    const existing = fields.find(
      (field) => field.label.toLowerCase() === label.toLowerCase(),
    );
    if (existing) {
      setError("A custom field with that name already exists.");
      return;
    }
    const created = await onAddField(label);
    if (!created) return;
    setFields((current) => [...current, created]);
    setCustomFields((current) => ({ ...current, [created.id]: "" }));
    setNewFieldLabel("");
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-zinc-900/30 p-0 sm:items-center sm:p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        ref={formRef}
        onSubmit={submit}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-zinc-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6"
        aria-label={item ? "Edit inventory item" : "Add inventory item"}
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">{item ? "Edit item" : "Add item"}</h2>
            <p className="mt-1 text-sm text-zinc-500">{collection.title}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4">
          <label className="block text-sm font-medium text-zinc-700">
            Name <span className="text-rose-600">*</span>
            <input autoFocus required value={name} onChange={(event) => setName(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-400" />
          </label>

          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-zinc-700">Status</legend>
            <div className="flex gap-2">
              {(["owned", "wishlist"] as const).map((value) => (
                <button key={value} type="button" onClick={() => setStatus(value)} className={`rounded-full border px-3 py-1.5 text-xs font-medium capitalize ${status === value ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"}`}>
                  {value === "wishlist" ? "Wishlist" : "Owned"}
                </button>
              ))}
            </div>
          </fieldset>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-zinc-700">Photo</label>
            <div
              onDragOver={(event) => event.preventDefault()}
              onDrop={onDrop}
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 py-4 text-center hover:border-zinc-400"
            >
              {previewUrl || imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewUrl ?? imageUrl} alt="Inventory item preview" className="mb-2 max-h-40 max-w-full rounded-lg object-contain" />
              ) : (
                <ImagePlus className="mb-2 size-6 text-zinc-400" />
              )}
              <span className="text-xs font-medium text-zinc-700">Choose, drop, or paste a photo</span>
              <span className="mt-1 text-[11px] text-zinc-500">WebP compression · max 1200px</span>
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) setPhoto(file);
              event.target.value = "";
            }} />
            <label className="mt-2 block text-xs text-zinc-500">
              Or use an external image URL
              <input value={imageUrl} onChange={(event) => {
                setImageUrl(event.target.value);
                if (event.target.value) {
                  setImageFile(null);
                  if (previewUrl) URL.revokeObjectURL(previewUrl);
                  setPreviewUrl(null);
                }
              }} placeholder="https://…" className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-400" />
            </label>
          </div>

          <label className="block text-sm font-medium text-zinc-700">
            Tags
            <input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="e.g. vintage, blue, summer" className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-400" />
          </label>

          {fields.map((field) => (
            <label key={field.id} className="block text-sm font-medium text-zinc-700">
              {field.label}
              <input value={customFields[field.id] ?? ""} onChange={(event) => setCustomFields((current) => ({ ...current, [field.id]: event.target.value }))} className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-400" />
            </label>
          ))}
          <div className="flex gap-2">
            <input value={newFieldLabel} onChange={(event) => setNewFieldLabel(event.target.value)} onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void addField();
              }
            }} placeholder="Custom field name" aria-label="New custom field name" className="h-9 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-zinc-400" />
            <button type="button" onClick={() => void addField()} className="inline-flex h-9 items-center gap-1 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
              <Plus className="size-3.5" /> Add custom field
            </button>
          </div>

          <label className="block text-sm font-medium text-zinc-700">
            Notes
            <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} className="mt-1.5 w-full resize-y rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-400" />
          </label>
        </div>

        {error ? <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
        <div className="mt-5 flex items-center justify-between gap-2 border-t border-zinc-100 pt-4">
          {item && onDelete ? (
            <button type="button" disabled={busy} onClick={() => void onDelete()} className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50">
              <Trash2 className="size-4" /> Delete
            </button>
          ) : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="h-10 rounded-lg border border-zinc-200 px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50">Cancel</button>
            <button type="submit" disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50">
              {busy ? <Upload className="size-4 animate-pulse" /> : <Save className="size-4" />}
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
        <p className="mt-3 text-center text-[11px] text-zinc-400">⌘/Ctrl + S or Enter to save</p>
      </form>
    </div>
  );
}
