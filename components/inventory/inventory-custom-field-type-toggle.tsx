import type { InventoryCustomFieldType } from "@/lib/supabase/types/inventory";

export function InventoryCustomFieldTypeToggle({
  value,
  onChange,
  compact,
}: {
  value: InventoryCustomFieldType;
  onChange: (value: InventoryCustomFieldType) => void;
  compact?: boolean;
}) {
  return (
    <div
      className={`inline-flex shrink-0 rounded-lg border border-zinc-200 bg-white p-0.5 ${compact ? "" : ""}`}
      role="group"
      aria-label="Field type"
    >
      {(["text", "dropdown", "date"] as const).map((type) => (
        <button
          key={type}
          type="button"
          onClick={() => onChange(type)}
          className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
            value === type
              ? "bg-zinc-900 text-white"
              : "text-zinc-600 hover:bg-zinc-50"
          } ${compact ? "px-2 py-0.5" : "px-2.5 py-1 text-xs"}`}
        >
          {type === "text" ? "Text" : type === "dropdown" ? "Dropdown" : "Date"}
        </button>
      ))}
    </div>
  );
}