"use client";

import { useMemo, useState, type ChangeEvent } from "react";
import Papa from "papaparse";
import { FileUp, X } from "lucide-react";

import { formatSupabaseError } from "@/lib/supabase/errors";
import { createCustomFieldDef } from "@/lib/inventory/custom-field-defs";
import { normalizeInventoryPurchaseDate } from "@/lib/inventory/purchase-date";
import type {
  InventoryCollection,
  InventoryCustomFieldDef,
  InventoryItem,
  InventoryStatus,
} from "@/lib/supabase/types/inventory";

type CsvRow = Record<string, string>;
type ColumnTarget =
  | "name"
  | "status"
  | "photo"
  | "tags"
  | "notes"
  | "purchase_date"
  | "skip"
  | `custom:${string}`
  | `new:${string}`;

function guessTarget(header: string, fields: InventoryCustomFieldDef[]): ColumnTarget {
  const normalized = header.trim().toLowerCase();
  if (["name", "title", "item"].includes(normalized)) return "name";
  if (["status", "owned", "wishlist"].includes(normalized)) return "status";
  if (["photo", "photo url", "image", "image url", "url"].includes(normalized)) return "photo";
  if (normalized === "tags" || normalized === "tag") return "tags";
  if (normalized === "notes" || normalized === "note" || normalized === "description") return "notes";
  if (normalized === "purchase date" || normalized === "purchase_date" || normalized === "purchased")
    return "purchase_date";
  const field = fields.find((entry) => entry.label.trim().toLowerCase() === normalized);
  return field ? `custom:${field.id}` : "skip";
}

function parseStatus(value: string): InventoryStatus {
  const normalized = value.trim().toLowerCase();
  return ["wishlist", "want", "no", "false", "0"].includes(normalized)
    ? "wishlist"
    : "owned";
}

function splitTags(value: string) {
  return value.split(/[;,]/).map((tag) => tag.trim()).filter(Boolean);
}

export function InventoryCsvImportModal({
  collection,
  onClose,
  onImport,
}: {
  collection: InventoryCollection;
  onClose: () => void;
  onImport: (
    definitions: InventoryCustomFieldDef[],
    rows: Omit<InventoryItem, "id" | "user_id" | "collection_id" | "created_at" | "updated_at">[],
  ) => Promise<void>;
}) {
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<CsvRow[]>([]);
  const [mapping, setMapping] = useState<Record<string, ColumnTarget>>({});
  const [fields, setFields] = useState(collection.custom_field_defs);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameHeader = headers.find((header) => mapping[header] === "name");
  const previewRows = useMemo(() => {
    const fieldsById = new Map(fields.map((field) => [field.id, field]));
    return rows.flatMap((row) => {
      const name = nameHeader ? row[nameHeader]?.trim() : "";
      if (!name) return [];
      const mapped: Omit<
        InventoryItem,
        "id" | "user_id" | "collection_id" | "created_at" | "updated_at"
      > = {
        name,
        status: "owned",
        quantity: 1,
        has_scraps: false,
        scrap_note: null,
        image_url: null,
        color_hex: null,
        tags: [],
        notes: null,
        purchase_date: null,
        custom_fields: {},
      };
      for (const header of headers) {
        const value = row[header]?.trim() ?? "";
        const target = mapping[header];
        if (!value || !target || target === "skip" || target === "name") continue;
        if (target === "status") mapped.status = parseStatus(value);
        else if (target === "photo") mapped.image_url = value;
        else if (target === "tags") mapped.tags = splitTags(value);
        else if (target === "notes") mapped.notes = value;
        else if (target === "purchase_date")
          mapped.purchase_date = normalizeInventoryPurchaseDate(value);
        else {
          const fieldId = target.startsWith("custom:")
            ? target.slice("custom:".length)
            : fields.find((field) => field.label.toLowerCase() === target.slice("new:".length).toLowerCase())?.id;
          if (fieldId && fieldsById.has(fieldId)) mapped.custom_fields[fieldId] = value;
        }
      }
      return [mapped];
    });
  }, [fields, headers, mapping, nameHeader, rows]);

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setHeaders([]);
    setRows([]);
    setMapping({});
    Papa.parse<CsvRow>(file, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (header) => header.trim(),
      complete: (result) => {
        if (result.errors.length) {
          setError(result.errors.map((entry) => entry.message).join("; "));
          return;
        }
        const parsedHeaders = result.meta.fields ?? [];
        setHeaders(parsedHeaders);
        setRows(result.data);
        const initial: Record<string, ColumnTarget> = {};
        for (const header of parsedHeaders) initial[header] = guessTarget(header, collection.custom_field_defs);
        setMapping(initial);
      },
      error: (parseError) => setError(parseError.message),
    });
  }

  function selectTarget(header: string, target: ColumnTarget) {
    if (target.startsWith("new:")) {
      const label = target.slice("new:".length);
      let field = fields.find((entry) => entry.label.toLowerCase() === label.toLowerCase());
      if (!field) {
        field = createCustomFieldDef({ label });
        setFields((current) => [...current, field!]);
      }
      setMapping((current) => ({ ...current, [header]: `custom:${field!.id}` }));
      return;
    }
    setMapping((current) => ({ ...current, [header]: target }));
  }

  async function importRows() {
    if (!nameHeader) {
      setError("Map one column to Name before importing.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onImport(fields, previewRows);
    } catch (importError) {
      setError(formatSupabaseError(importError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-zinc-900/30 p-0 sm:items-center sm:p-4" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl border border-zinc-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6" aria-label="Import inventory CSV">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div><h2 className="text-lg font-semibold text-zinc-900">Import CSV</h2><p className="mt-1 text-sm text-zinc-500">Map your spreadsheet columns for {collection.title}.</p></div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100" aria-label="Close"><X className="size-4" /></button>
        </div>
        <label className="mb-5 flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-4 hover:border-zinc-400">
          <FileUp className="size-5 text-zinc-500" />
          <span><span className="block text-sm font-medium text-zinc-800">Choose a .csv file</span><span className="mt-0.5 block text-xs text-zinc-500">Quoted commas and multiline cells are supported.</span></span>
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={readFile} />
        </label>

        {headers.length > 0 ? (
          <>
            <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold text-zinc-900">Column Mapping</h3><span className="text-xs text-zinc-500">{previewRows.length} valid rows</span></div>
            <div className="overflow-x-auto rounded-xl border border-zinc-200">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="bg-zinc-50 text-xs font-medium text-zinc-500"><tr><th className="px-3 py-2.5">CSV Header</th><th className="px-3 py-2.5">Sample value</th><th className="px-3 py-2.5">Import as</th></tr></thead>
                <tbody className="divide-y divide-zinc-100">
                  {headers.map((header) => (
                    <tr key={header}>
                      <td className="max-w-40 truncate px-3 py-2.5 font-medium text-zinc-800">{header}</td>
                      <td className="max-w-56 truncate px-3 py-2.5 text-xs text-zinc-500">{rows[0]?.[header] || "—"}</td>
                      <td className="px-3 py-2.5">
                        <select value={mapping[header] ?? "skip"} onChange={(event) => selectTarget(header, event.target.value as ColumnTarget)} className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2 text-xs text-zinc-800 outline-none focus:border-zinc-400">
                          <optgroup label="Built-in fields">
                            <option value="name">Name</option><option value="status">Status (Owned/Wishlist)</option><option value="photo">Photo URL</option><option value="tags">Tags</option><option value="purchase_date">Purchase Date</option><option value="notes">Notes</option>
                          </optgroup>
                          {fields.length ? <optgroup label="Custom fields">{fields.map((field) => <option key={field.id} value={`custom:${field.id}`}>{field.label}</option>)}</optgroup> : null}
                          <optgroup label="Other"><option value={`new:${header}`}>+ Create new custom field (“{header}”)</option><option value="skip">Skip column</option></optgroup>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
              <p className="mb-2 text-xs font-semibold text-zinc-700">Preview</p>
              <div className="space-y-1.5">
                {previewRows.slice(0, 3).map((row, index) => <p key={`${row.name}-${index}`} className="truncate text-xs text-zinc-600"><span className="font-medium text-zinc-800">{row.name}</span>{row.tags.length ? ` · ${row.tags.join(", ")}` : ""}{row.status === "wishlist" ? " · Wishlist" : ""}</p>)}
                {!previewRows.length ? <p className="text-xs text-zinc-500">Map a column to Name to preview valid rows.</p> : null}
              </div>
            </div>
          </>
        ) : null}

        {error ? <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-2 border-t border-zinc-100 pt-4">
          <button type="button" onClick={onClose} className="h-10 rounded-lg border border-zinc-200 px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50">Cancel</button>
          <button type="button" disabled={!headers.length || !previewRows.length || busy} onClick={() => void importRows()} className="h-10 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Importing…" : `Import ${previewRows.length} items`}</button>
        </div>
      </section>
    </div>
  );
}
