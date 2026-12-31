/** ASCII-safe storage key stem from an original PDF file name (display name stays in JSON). */
export function storageSafePdfStem(originalFileName: string): string {
  const withoutExt = originalFileName.replace(/\.pdf$/i, "").trim();
  const slug = withoutExt
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 72);
  return slug || "manual";
}

export function manualPdfObjectPath(
  userId: string,
  fileId: string,
  originalFileName: string,
): string {
  const stem = storageSafePdfStem(originalFileName);
  return `${userId}/${stem}-${fileId}.pdf`;
}