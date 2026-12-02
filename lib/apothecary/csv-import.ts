import type {
  ApothecaryCsvImportRow,
  ApothecaryOilStatus,
} from "@/lib/supabase/types/apothecary";

type ParsedCsvResult = {
  oils: ApothecaryCsvImportRow[];
  skippedCount: number;
};

function parseCsvRows(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += character;
      }
      continue;
    }

    if (character === '"' && cell.length === 0) {
      quoted = true;
    } else if (character === ",") {
      row.push(cell);
      cell = "";
    } else if (character === "\n" || character === "\r") {
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
      if (character === "\r" && source[index + 1] === "\n") index += 1;
    } else {
      cell += character;
    }
  }

  if (quoted) throw new Error("The CSV has an unfinished quoted field.");
  if (cell.length || row.length) {
    row.push(cell);
    if (row.some((value) => value.trim())) rows.push(row);
  }
  return rows;
}

function splitTags(value: string | undefined): string[] {
  if (!value?.trim()) return [];
  const tags = value.split(",").map((tag) => tag.trim()).filter(Boolean);
  return [...new Map(tags.map((tag) => [tag.toLocaleLowerCase(), tag])).values()];
}

function cellValue(row: string[], columns: Map<string, number>, name: string) {
  const index = columns.get(name.toLocaleLowerCase());
  return index === undefined ? "" : (row[index] ?? "").trim();
}

function cleanCatalogNumber(value: string) {
  const trimmed = value.trim();
  return trimmed.replace(/^(-?\d+)\.0+$/, "$1") || null;
}

function integerOrNull(value: string) {
  if (!value.trim()) return null;
  const parsed = Number(value.trim());
  return Number.isInteger(parsed) ? parsed : null;
}

function isOwned(value: string) {
  return ["yes", "true", "1", "owned", "x"].includes(value.trim().toLowerCase());
}

export function parseApothecaryCsv(
  text: string,
  defaultStatus: ApothecaryOilStatus = "wishlist",
): ParsedCsvResult {
  const [headerRow, ...dataRows] = parseCsvRows(text);
  if (!headerRow) throw new Error("Choose a CSV file with a header row.");

  const columns = new Map<string, number>();
  headerRow.forEach((header, index) => {
    const key = header.trim().toLocaleLowerCase();
    if (key && !key.startsWith("unnamed:") && !columns.has(key)) {
      columns.set(key, index);
    }
  });
  if (!columns.has("name")) {
    throw new Error('This CSV needs a "Name" column.');
  }

  let skippedCount = 0;
  const oils: ApothecaryCsvImportRow[] = [];
  for (const row of dataRows) {
    const name = cellValue(row, columns, "name");
    if (!name) {
      skippedCount += 1;
      continue;
    }

    const sets = splitTags(cellValue(row, columns, "sets"));
    const moods = splitTags(cellValue(row, columns, "mood"));
    const scentTypes = splitTags(cellValue(row, columns, "scent type"));
    const ownedCell = cellValue(row, columns, "owned");
    const ownershipSpecified = ownedCell.length > 0;
    const status = (
      ownershipSpecified
        ? isOwned(ownedCell) ? "owned" : "wishlist"
        : defaultStatus
    ) satisfies ApothecaryOilStatus;
    const brand = cellValue(row, columns, "brand") || "P&J Trading";
    const setCount = integerOrNull(cellValue(row, columns, "count"));

    oils.push({
      name,
      brand,
      status,
      ownership_status: status,
      note_tier: null,
      sets,
      set_name: sets[0] ?? null,
      moods,
      mood: moods[0] ?? null,
      scent_types: scentTypes,
      scent_type: scentTypes[0] ?? null,
      bottle_size: cellValue(row, columns, "size") || null,
      catalog_number: cleanCatalogNumber(cellValue(row, columns, "no.")),
      set_count: setCount,
      image_url: null,
      is_running_low: false,
      aroma_notes: null,
      ownershipSpecified,
    });
  }

  return { oils, skippedCount };
}
