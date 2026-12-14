export const MEMORY_TAG_COLORS = [
  "stone",
  "rose",
  "amber",
  "emerald",
  "sky",
  "indigo",
  "purple",
] as const;

export type MemoryTagColor = (typeof MEMORY_TAG_COLORS)[number];

export function memoryTagPillClass(color: string): string {
  const token = MEMORY_TAG_COLORS.includes(color as MemoryTagColor)
    ? color
    : "stone";
  const map: Record<MemoryTagColor, string> = {
    stone: "border-stone-200 bg-stone-50 text-stone-700",
    rose: "border-rose-200 bg-rose-50 text-rose-800",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-800",
    sky: "border-sky-200 bg-sky-50 text-sky-800",
    indigo: "border-indigo-200 bg-indigo-50 text-indigo-800",
    purple: "border-purple-200 bg-purple-50 text-purple-800",
  };
  return map[token as MemoryTagColor];
}