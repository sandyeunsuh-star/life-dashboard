import type { InventoryCustomFieldDef, InventoryCustomFieldType } from "@/lib/supabase/types/inventory";

type RawCustomFieldDef = {
  id?: string;
  key?: string;
  label?: string;
  type?: string;
  options?: unknown;
};

export function customFieldStorageKeyFromLabel(label: string): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug ? `field-${slug}` : "";
}

function fieldIdFromLabel(label: string): string {
  return customFieldStorageKeyFromLabel(label) || crypto.randomUUID();
}

export function isLabelDerivedCustomFieldId(id: string, label: string): boolean {
  const derived = customFieldStorageKeyFromLabel(label);
  return Boolean(derived) && id === derived;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function formatInventoryCustomFieldDisplayValue(
  field: InventoryCustomFieldDef,
  raw: string | undefined,
): string {
  const value = raw?.trim() ?? "";
  if (!value) return "";
  if (field.type === "date" && ISO_DATE_RE.test(value)) {
    const [year, month, day] = value.split("-").map((part) => Number(part));
    if (Number.isFinite(year) && Number.isFinite(month) && Number.isFinite(day)) {
      return new Date(year, month - 1, day).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
  }
  return value;
}

function normalizeOptions(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const options: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const value = entry.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    options.push(value);
  }
  return options.length ? options : undefined;
}

export function parseDropdownOptions(input: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of input.split(",")) {
    const value = part.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

export function normalizeCustomFieldDef(raw: unknown): InventoryCustomFieldDef | null {
  if (typeof raw === "string") {
    const label = raw.trim();
    if (!label) return null;
    return { id: fieldIdFromLabel(label), label, type: "text" };
  }
  if (!raw || typeof raw !== "object") return null;
  const entry = raw as RawCustomFieldDef;
  const label = typeof entry.label === "string" ? entry.label.trim() : "";
  const idRaw = entry.id ?? entry.key;
  const id = typeof idRaw === "string" && idRaw.trim() ? idRaw.trim() : label ? fieldIdFromLabel(label) : "";
  if (!id || !label) return null;

  const type: InventoryCustomFieldType =
    entry.type === "dropdown" ? "dropdown" : entry.type === "date" ? "date" : "text";
  if (type === "dropdown") {
    return {
      id,
      label,
      type: "dropdown",
      options: normalizeOptions(entry.options) ?? [],
    };
  }
  if (type === "date") {
    return { id, label, type: "date" };
  }
  return { id, label, type: "text" };
}

export function normalizeCustomFieldDefs(raw: unknown): InventoryCustomFieldDef[] {
  if (!Array.isArray(raw)) return [];
  const defs: InventoryCustomFieldDef[] = [];
  const seenIds = new Set<string>();
  for (const entry of raw) {
    const normalized = normalizeCustomFieldDef(entry);
    if (!normalized || seenIds.has(normalized.id)) continue;
    seenIds.add(normalized.id);
    defs.push(normalized);
  }
  return defs;
}

export function createCustomFieldDef(input: {
  label: string;
  type?: InventoryCustomFieldType;
  options?: string[];
}): InventoryCustomFieldDef {
  const label = input.label.trim();
  const type =
    input.type === "dropdown" ? "dropdown" : input.type === "date" ? "date" : "text";
  if (type === "dropdown") {
    return {
      id: crypto.randomUUID(),
      label,
      type: "dropdown",
      options: input.options?.length ? [...input.options] : [],
    };
  }
  if (type === "date") {
    return { id: crypto.randomUUID(), label, type: "date" };
  }
  return { id: crypto.randomUUID(), label, type: "text" };
}

export function applyCustomFieldStorageKeyChanges(
  customFields: Record<string, string>,
  removedKeys: string[],
  keyMigrations: Array<{ from: string; to: string }>,
): Record<string, string> {
  const next = { ...customFields };
  for (const { from, to } of keyMigrations) {
    if (!(from in next)) continue;
    next[to] = next[from]!;
    delete next[from];
  }
  for (const key of removedKeys) {
    delete next[key];
  }
  return next;
}

export function reconcileCustomFieldDefinitions(
  previous: InventoryCustomFieldDef[],
  next: InventoryCustomFieldDef[],
): {
  definitions: InventoryCustomFieldDef[];
  removedKeys: string[];
  keyMigrations: Array<{ from: string; to: string }>;
} {
  const prevById = new Map(previous.map((field) => [field.id, field]));
  const nextIds = new Set(next.map((field) => field.id));
  const removedKeys = previous.filter((field) => !nextIds.has(field.id)).map((field) => field.id);
  const keyMigrations: Array<{ from: string; to: string }> = [];
  const assignedIds = new Set<string>();
  const definitions: InventoryCustomFieldDef[] = [];

  for (const field of next) {
    const prev = prevById.get(field.id);
    let id = field.id;
    if (prev && prev.label !== field.label && isLabelDerivedCustomFieldId(prev.id, prev.label)) {
      const candidate = customFieldStorageKeyFromLabel(field.label);
      if (
        candidate &&
        candidate !== prev.id &&
        !nextIds.has(candidate) &&
        !assignedIds.has(candidate)
      ) {
        keyMigrations.push({ from: prev.id, to: candidate });
        id = candidate;
      }
    }
    assignedIds.add(id);
    definitions.push({ ...field, id });
  }

  return { definitions, removedKeys, keyMigrations };
}

export function dropdownSelectOptions(
  field: InventoryCustomFieldDef,
  currentValue: string,
): string[] {
  const base = field.type === "dropdown" ? (field.options ?? []) : [];
  const trimmed = currentValue.trim();
  if (trimmed && !base.some((option) => option === trimmed)) {
    return [...base, trimmed];
  }
  return base;
}

export function appendDropdownOption(
  field: InventoryCustomFieldDef,
  option: string,
): InventoryCustomFieldDef {
  if (field.type !== "dropdown") return field;
  const value = option.trim();
  if (!value) return field;
  const existing = field.options ?? [];
  if (existing.some((entry) => entry.toLowerCase() === value.toLowerCase())) {
    return field;
  }
  return { ...field, options: [...existing, value] };
}

export function optionsToCommaSeparated(options: string[] | undefined): string {
  return options?.join(", ") ?? "";
}