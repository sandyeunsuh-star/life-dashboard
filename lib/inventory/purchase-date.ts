const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeInventoryPurchaseDate(
  value: string | null | undefined,
): string | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return null;
  if (!ISO_DATE_RE.test(trimmed)) return null;
  const [year, month, day] = trimmed.split("-").map((part) => Number(part));
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return null;
  }
  const probe = new Date(year, month - 1, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }
  return trimmed;
}

export function formatInventoryPurchaseDate(
  value: string | null | undefined,
): string {
  const normalized = normalizeInventoryPurchaseDate(value);
  if (!normalized) return "";
  const [year, month, day] = normalized.split("-").map((part) => Number(part));
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}