export function formatKrw(amount: number, mask = false): string {
  if (mask) return "••••••";
  const rounded = Math.round(amount);
  return rounded < 0
    ? `-₩${Math.abs(rounded).toLocaleString("en-US")}`
    : `₩${rounded.toLocaleString("en-US")}`;
}

export function formatPercent(fraction: number, digits = 1): string {
  return `${(fraction * 100).toFixed(digits)}%`;
}