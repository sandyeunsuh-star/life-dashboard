import { Archive } from "lucide-react";

import type { InventoryItem } from "@/lib/supabase/types/inventory";

type InventoryItemThumbnailProps = {
  item: Pick<InventoryItem, "image_url" | "color_hex" | "name">;
  placeholderIcon?: string | null;
  className?: string;
  imageClassName?: string;
  /** `cover` crops; `contain` shows the full image without clipping. */
  fit?: "cover" | "contain";
  /** When true with `contain`, adds padded #FAF9F7 framing on the outer wrapper. */
  framed?: boolean;
};

export function InventoryItemThumbnail({
  item,
  placeholderIcon,
  className = "",
  imageClassName = "",
  fit = "contain",
  framed = true,
}: InventoryItemThumbnailProps) {
  if (item.image_url?.trim()) {
    const objectClass = fit === "cover" ? "object-cover" : "object-contain";
    const img = (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={item.image_url.trim()}
        alt=""
        loading="lazy"
        className={`${objectClass} ${imageClassName || "h-full w-full"}`.trim()}
      />
    );

    if (fit === "contain" && framed) {
      return (
        <div
          className={`flex items-center justify-center overflow-hidden bg-[#FAF9F7] p-4 ${className}`}
        >
          {img}
        </div>
      );
    }

    return (
      <div className={`overflow-hidden ${className}`}>
        {img}
      </div>
    );
  }

  const swatch = item.color_hex?.trim();
  if (swatch) {
    return (
      <div
        className={`group/swatch relative overflow-hidden ring-1 ring-inset ring-black/10 ${className}`}
        style={{ backgroundColor: swatch }}
        aria-hidden
      >
        <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[9px] font-medium tabular-nums text-white opacity-0 transition group-hover/swatch:opacity-100">
          {swatch.toUpperCase()}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center justify-center bg-zinc-50 text-zinc-300 ${className}`}
      aria-hidden
    >
      {placeholderIcon ? (
        <span className="text-2xl">{placeholderIcon}</span>
      ) : (
        <Archive className="size-6" />
      )}
    </div>
  );
}