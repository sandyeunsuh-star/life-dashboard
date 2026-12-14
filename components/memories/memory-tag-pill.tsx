import { memoryTagPillClass } from "@/lib/memories/tag-colors";

export function MemoryTagPill({
  name,
  colorToken,
  active = false,
  onClick,
}: {
  name: string;
  colorToken: string;
  active?: boolean;
  onClick?: () => void;
}) {
  const className = [
    "rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
    memoryTagPillClass(colorToken),
    active ? "ring-2 ring-stone-400/50 ring-offset-1" : "",
    onClick ? "cursor-pointer hover:brightness-[0.98]" : "",
  ].join(" ");

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={className}>
        {name}
      </button>
    );
  }

  return <span className={className}>{name}</span>;
}