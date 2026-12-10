/** Normalize user input to `#RRGGBB` or `null` if empty/invalid. */
export function normalizeInventoryColorHex(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  const body = withHash.slice(1);
  if (/^[0-9a-fA-F]{3}$/.test(body)) {
    const expanded = body
      .split("")
      .map((char) => `${char}${char}`)
      .join("");
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(body)) {
    return `#${body.toUpperCase()}`;
  }
  return null;
}

/** Value safe for `<input type="color">` (lowercase `#rrggbb`). */
export function inventoryColorHexForPicker(hex: string | null | undefined): string {
  const normalized = hex ? normalizeInventoryColorHex(hex) : null;
  return normalized ? normalized.toLowerCase() : "#808080";
}

export function isInventoryColorHexInputPartial(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  const body = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;
  return /^#?[0-9a-fA-F]{0,6}$/.test(trimmed.startsWith("#") ? trimmed : `#${body}`);
}