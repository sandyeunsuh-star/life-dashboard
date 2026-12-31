import type { Manual, ManualFile } from "@/lib/supabase/types/manuals";

/** All PDFs for a manual, merging legacy single-column rows with manual_files. */
export function resolveManualFiles(manual: Manual): ManualFile[] {
  const fromJson = manual.manual_files ?? [];
  if (fromJson.length > 0) return fromJson;
  if (manual.pdf_path && manual.pdf_url) {
    return [
      {
        path: manual.pdf_path,
        url: manual.pdf_url,
        name: `${manual.title.trim() || "Manual"}.pdf`,
        size: manual.file_size_bytes,
      },
    ];
  }
  return [];
}

export function totalManualFileBytes(manual: Manual): number {
  return resolveManualFiles(manual).reduce((sum, f) => sum + f.size, 0);
}