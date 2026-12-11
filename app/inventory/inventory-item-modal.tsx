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
import {
  appendDropdownOption,
  dropdownSelectOptions,
  optionsToCommaSeparated,
  parseDropdownOptions,
} from "@/lib/inventory/custom-field-defs";
import {
  inventoryColorHexForPicker,
  isInventoryColorHexInputPartial,
  normalizeInventoryColorHex,
} from "@/lib/inventory/color-hex";
import { InventoryCustomFieldTypeToggle } from "@/components/inventory/inventory-custom-field-type-toggle";
import type {
  InventoryCollection,
  InventoryCustomFieldDef,
  InventoryCustomFieldType,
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
  onUpdateFieldDef,
}: {
  collection: InventoryCollection;
  item: InventoryItem | null;
  onClose: () => void;
  onSave: (values: {
    name: string;
    status: InventoryStatus;
    quantity: number;
    has_scraps: boolean;
    scrap_note: string | null;
    image_url: string | null;
    color_hex: string | null;
    tags: string[];
    purchase_date: string | null;
    notes: string;
    custom_fields: Record<string, string>;
  }) => Promise<void>;
  onDelete?: () => Promise<void>;
  onAddField: (input: {
    label: string;
    type?: InventoryCustomFieldType;
    options?: string[];
  }) => Promise<InventoryCustomFieldDef | null>;
  onUpdateFieldDef: (field: InventoryCustomFieldDef) => Promise<InventoryCustomFieldDef | null>;
}) {
  const [name, setName] = useState(item?.name ?? "");
  const [status, setStatus] = useState<InventoryStatus>(item?.status ?? "owned");
  const [quantity, setQuantity] = useState(item?.status === "wishlist" ? 0 : item?.quantity ?? 1);
  const [hasScraps, setHasScraps] = useState(item?.has_scraps ?? false);
  const [scrapNote, setScrapNote] = useState(item?.scrap_note ?? "");
  const [imageUrl, setImageUrl] = useState(item?.image_url ?? "");
  const [colorHexText, setColorHexText] = useState(item?.color_hex ?? "");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [tags, setTags] = useState(item?.tags.join(", ") ?? "");
  const [purchaseDate, setPurchaseDate] = useState(item?.purchase_date ?? "");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [customFields, setCustomFields] = useState<Record<string, string>>(
    item?.custom_fields ?? {},
  );
  const [fields, setFields] = useState(collection.custom_field_defs);
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldType, setNewFieldType] = useState<InventoryCustomFieldType>("text");
  const [newFieldOptionsText, setNewFieldOptionsText] = useState("");
  const [addOptionDraft, setAddOptionDraft] = useState<Record<string, string>>({});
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

  useEffect(() => {
    setFields(collection.custom_field_defs);
  }, [collection.custom_field_defs]);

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
      const normalizedColor = normalizeInventoryColorHex(colorHexText);
      if (colorHexText.trim() && !normalizedColor) {
        setError("Enter a valid hex color (e.g. #D96B52).");
        setBusy(false);
        return;
      }
      const wishlist = status === "wishlist";
      await onSave({
        name: name.trim(),
        status,
        quantity: wishlist ? 0 : Math.max(0, quantity),
        has_scraps: wishlist ? false : hasScraps,
        scrap_note: wishlist ? null : hasScraps ? scrapNote.trim() || null : null,
        image_url: finalImageUrl,
        color_hex: normalizedColor,
        tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean),
        purchase_date: purchaseDate.trim() || null,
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
    const options =
      newFieldType === "dropdown" ? parseDropdownOptions(newFieldOptionsText) : undefined;
    const created = await onAddField({ label, type: newFieldType, options });
    if (!created) return;
    setFields((current) => [...current, created]);
    setCustomFields((current) => ({ ...current, [created.id]: "" }));
    setNewFieldLabel("");
    setNewFieldType("text");
    setNewFieldOptionsText("");
  }

  async function persistFieldOption(field: InventoryCustomFieldDef, option: string) {
    const next = appendDropdownOption(field, option);
    if (next === field) return field;
    const saved = await onUpdateFieldDef(next);
    if (saved) setFields((current) => current.map((entry) => (entry.id === saved.id ? saved : entry)));
    return saved ?? next;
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
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setStatus(value);
                    if (value === "wishlist") {
                      setQuantity(0);
                      setHasScraps(false);
                      setScrapNote("");
                    } else if (quantity === 0) {
                      setQuantity(1);
                    }
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium capitalize ${status === value ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"}`}
                >
                  {value === "wishlist" ? "Wishlist" : "Owned"}
                </button>
              ))}
            </div>
          </fieldset>

          {status !== "wishlist" ? (
            <div className="space-y-3">
              <div>
                <span className="mb-1.5 block text-sm font-medium text-zinc-700">Quantity</span>
                <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((current) => Math.max(0, current - 1))}
                    className="inline-flex size-10 items-center justify-center text-zinc-500 hover:bg-zinc-50"
                    aria-label="Decrease quantity"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={0}
                    value={quantity}
                    onChange={(event) =>
                      setQuantity(Math.max(0, Number(event.target.value) || 0))
                    }
                    className="w-14 border-x border-zinc-200 bg-transparent py-2 text-center text-sm font-medium tabular-nums outline-none"
                    aria-label="Quantity"
                  />
                  <button
                    type="button"
                    onClick={() => setQuantity((current) => current + 1)}
                    className="inline-flex size-10 items-center justify-center text-zinc-500 hover:bg-zinc-50"
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => {
                    setHasScraps((open) => !open);
                    if (hasScraps) setScrapNote("");
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    hasScraps
                      ? "border-amber-300 bg-amber-50 text-amber-900"
                      : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                  }`}
                >
                  Leftover scraps
                </button>
                {hasScraps ? (
                  <input
                    value={scrapNote}
                    onChange={(event) => setScrapNote(event.target.value)}
                    placeholder="~40g cake"
                    className="mt-2 h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-zinc-400"
                  />
                ) : null}
              </div>
            </div>
          ) : null}

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-zinc-700">
                Color swatch <span className="font-normal text-zinc-400">optional</span>
              </span>
              {colorHexText.trim() ? (
                <button
                  type="button"
                  onClick={() => setColorHexText("")}
                  className="text-xs font-medium text-zinc-500 hover:text-zinc-800"
                >
                  Clear color
                </button>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={inventoryColorHexForPicker(colorHexText)}
                onChange={(event) => {
                  const next = event.target.value.toUpperCase();
                  setColorHexText(next);
                }}
                className="size-10 shrink-0 cursor-pointer rounded-lg border border-zinc-200 bg-white p-0.5"
                aria-label="Pick color swatch"
              />
              <input
                value={colorHexText}
                onChange={(event) => {
                  const next = event.target.value;
                  if (isInventoryColorHexInputPartial(next)) setColorHexText(next);
                }}
                onBlur={() => {
                  const normalized = normalizeInventoryColorHex(colorHexText);
                  if (normalized) setColorHexText(normalized);
                }}
                placeholder="#D96B52"
                spellCheck={false}
                className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm text-zinc-900 outline-none focus:border-zinc-400"
                aria-label="Hex color"
              />
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              Used when there is no photo — great for yarn, fabric, and paint chips.
            </p>
          </div>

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

          <label className="block text-sm font-medium text-zinc-700">
            Purchase Date{" "}
            <span className="font-normal text-zinc-400">optional</span>
            <input
              type="date"
              value={purchaseDate}
              onChange={(event) => setPurchaseDate(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-400"
            />
          </label>

          {fields.map((field) => {
            const value = customFields[field.id] ?? "";
            if (field.type === "date") {
              return (
                <label key={field.id} className="block text-sm font-medium text-zinc-700" htmlFor={`custom-field-${field.id}`}>
                  {field.label}
                  <input
                    id={`custom-field-${field.id}`}
                    type="date"
                    value={value}
                    onChange={(event) =>
                      setCustomFields((current) => ({ ...current, [field.id]: event.target.value }))
                    }
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-400"
                  />
                </label>
              );
            }
            if (field.type === "dropdown") {
              const selectOptions = dropdownSelectOptions(field, value);
              const isLegacyValue =
                Boolean(value.trim()) && !(field.options ?? []).includes(value);
              const draft = addOptionDraft[field.id] ?? "";
              return (
                <div key={field.id} className="space-y-1.5">
                  <label className="block text-sm font-medium text-zinc-700" htmlFor={`custom-field-${field.id}`}>
                    {field.label}
                  </label>
                  <select
                    id={`custom-field-${field.id}`}
                    value={value}
                    onChange={(event) =>
                      setCustomFields((current) => ({
                        ...current,
                        [field.id]: event.target.value,
                      }))
                    }
                    className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-400"
                  >
                    <option value="">— Select —</option>
                    {selectOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                  {isLegacyValue ? (
                    <p className="text-[11px] text-amber-800">
                      Saved value isn’t in the dropdown list yet — use Add option to keep it.
                    </p>
                  ) : null}
                  <div className="flex gap-2">
                    <input
                      value={draft}
                      onChange={(event) =>
                        setAddOptionDraft((current) => ({
                          ...current,
                          [field.id]: event.target.value,
                        }))
                      }
                      placeholder="New option"
                      aria-label={`Add option for ${field.label}`}
                      className="h-8 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs outline-none focus:border-zinc-400"
                    />
                    <button
                      type="button"
                      disabled={!draft.trim() && !value}
                      onClick={() => {
                        const option = (draft.trim() || value).trim();
                        if (!option) return;
                        void persistFieldOption(field, option).then(() => {
                          setCustomFields((current) => ({ ...current, [field.id]: option }));
                          setAddOptionDraft((current) => ({ ...current, [field.id]: "" }));
                        });
                      }}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-zinc-200 px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                    >
                      <Plus className="size-3" /> Add option
                    </button>
                  </div>
                </div>
              );
            }
            return (
              <label key={field.id} className="block text-sm font-medium text-zinc-700">
                {field.label}
                <input
                  value={value}
                  onChange={(event) =>
                    setCustomFields((current) => ({ ...current, [field.id]: event.target.value }))
                  }
                  className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-400"
                />
              </label>
            );
          })}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={newFieldLabel}
                onChange={(event) => setNewFieldLabel(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void addField();
                  }
                }}
                placeholder="Custom field name"
                aria-label="New custom field name"
                className="h-9 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-zinc-400"
              />
              <InventoryCustomFieldTypeToggle compact value={newFieldType} onChange={setNewFieldType} />
              <button
                type="button"
                onClick={() => void addField()}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                <Plus className="size-3.5" /> Add custom field
              </button>
            </div>
            {newFieldType === "dropdown" ? (
              <input
                value={newFieldOptionsText}
                onChange={(event) => setNewFieldOptionsText(event.target.value)}
                onBlur={() =>
                  setNewFieldOptionsText((current) =>
                    optionsToCommaSeparated(parseDropdownOptions(current)),
                  )
                }
                placeholder="Options (comma-separated), e.g. Blonde, Medium, Dark"
                aria-label="New dropdown options"
                className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-zinc-400"
              />
            ) : null}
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
