import Papa from "papaparse";

import type {
  MusicVinylCsvRow,
  MusicVinylStatus,
} from "@/lib/supabase/types/music-lounge";

export type ParsedVinylImport = {
  records: MusicVinylCsvRow[];
  skippedCount: number;
};

function normalizeHeader(value: string) {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

function valueFor(
  row: Record<string, string>,
  ...headers: string[]
): string {
  for (const header of headers) {
    const value = row[header];
    if (value?.trim()) return value.trim();
  }
  return "";
}

function splitList(value: string) {
  return [...new Set(
    value
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean),
  )];
}

function cleanYear(value: string): number | null {
  const match = value.trim().match(/^(\d{1,4})(?:\.0+)?$/);
  if (!match) return null;
  const year = Number(match[1]);
  return year > 0 ? year : null;
}

function cleanBarcode(value: string): string | null {
  const source = value.trim();
  if (!source) return null;
  const match = source.match(/^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i);
  if (!match || !match[4]) return source.replace(/^(-?\d+)\.0+$/, "$1");

  const sign = match[1] === "-" ? "-" : "";
  const integer = match[2] ?? "";
  const fraction = match[3] ?? "";
  const digits = `${integer}${fraction}`;
  const point = integer.length + Number(match[4]);
  let expanded: string;
  if (point <= 0) {
    expanded = `0.${"0".repeat(-point)}${digits}`;
  } else if (point >= digits.length) {
    expanded = `${digits}${"0".repeat(point - digits.length)}`;
  } else {
    expanded = `${digits.slice(0, point)}.${digits.slice(point)}`;
  }
  if (expanded.includes(".")) {
    const [whole, decimal = ""] = expanded.split(".");
    if (!/^0*$/.test(decimal)) return source;
    expanded = whole;
  }
  return `${sign}${expanded.replace(/^0+(?=\d)/, "")}`;
}

function cleanPurchaseDate(value: string): string | null {
  const source = value.trim();
  if (!source) return null;
  const usDate = source.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (usDate) {
    const month = Number(usDate[1]);
    const day = Number(usDate[2]);
    const year = Number(usDate[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    ) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
    return null;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(source)) {
    const date = new Date(`${source}T00:00:00Z`);
    return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== source
      ? null
      : source;
  }
  return source;
}

export function parseMusicVinylCsv(text: string): ParsedVinylImport {
  const result = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ""), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: normalizeHeader,
    dynamicTyping: false,
  });
  if (result.errors.length) {
    throw new Error(result.errors[0]?.message ?? "Could not parse this CSV file.");
  }

  const headers = result.meta.fields ?? [];
  if (!headers.includes("title")) {
    throw new Error('This CSV needs a "Title" column.');
  }
  if (!headers.includes("artists") && !headers.includes("artist(s)")) {
    throw new Error('This CSV needs an "Artists" or "Artist(s)" column.');
  }

  let skippedCount = 0;
  const records: MusicVinylCsvRow[] = [];
  for (const row of result.data) {
    const title = valueFor(row, "title");
    const artist = valueFor(row, "artists", "artist(s)");
    if (!title || !artist) {
      skippedCount += 1;
      continue;
    }
    const purchaseDate = cleanPurchaseDate(valueFor(row, "purchase date"));
    if (valueFor(row, "purchase date") && !purchaseDate) {
      throw new Error(`Invalid purchase date for "${title}".`);
    }
    const status: MusicVinylStatus = "owned";
    records.push({
      title,
      artist,
      status,
      cover_url: null,
      release_year: cleanYear(valueFor(row, "year")),
      genre: valueFor(row, "genre") || null,
      styles: splitList(valueFor(row, "style")),
      master_release_code: valueFor(row, "master release code") || null,
      barcode: cleanBarcode(valueFor(row, "barcode")),
      purchase_date: purchaseDate,
      pressing_color: null,
      rpm: null,
      condition: null,
      tracks: splitList(valueFor(row, "tracks")),
      favorite_tracks: [],
      listening_notes: null,
      moods: [],
    });
  }
  return { records, skippedCount };
}
