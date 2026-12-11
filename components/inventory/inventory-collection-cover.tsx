import { Archive } from "lucide-react";

import type { InventoryItem } from "@/lib/supabase/types/inventory";

import { InventoryItemThumbnail } from "./inventory-item-thumbnail";

const FRAME_CLASS =
  "flex h-full w-full items-center justify-center bg-[#FAF9F7]";

type InventoryCollectionCoverProps = {
  coverImageUrl: string | null;
  previewItems: InventoryItem[];
  variant?: "card" | "inline";
  className?: string;
};

export function InventoryCollectionCover({
  coverImageUrl,
  previewItems,
  variant = "card",
  className = "",
}: InventoryCollectionCoverProps) {
  const outerClass =
    variant === "card"
      ? `relative aspect-square overflow-hidden bg-[#FAF9F7] ${className}`
      : `relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-[#FAF9F7] ${className}`;

  const pad = variant === "inline" ? "p-1.5" : "p-3";

  if (coverImageUrl?.trim()) {
    return (
      <div className={outerClass}>
        <div className={`${FRAME_CLASS} ${pad}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={coverImageUrl.trim()}
            alt=""
            loading="lazy"
            className="h-full w-full object-contain"
          />
        </div>
      </div>
    );
  }

  const photos = previewItems.filter((item) => item.image_url).slice(0, 4);
  if (photos.length) {
    return (
      <div className={outerClass}>
        <div
          className={`grid h-full w-full gap-0.5 ${
            photos.length === 1
              ? "grid-cols-1 grid-rows-1"
              : "grid-cols-2 grid-rows-2"
          }`}
        >
          {photos.map((item) => (
            <InventoryItemThumbnail
              key={item.id}
              item={item}
              fit="contain"
              framed
              className={`h-full w-full min-h-0 min-w-0 ${pad === "p-1.5" ? "!p-1.5" : ""}`}
            />
          ))}
          {photos.length === 2 ? <div className="bg-zinc-200/60" /> : null}
          {photos.length === 3 ? <div className="bg-zinc-200/60" /> : null}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${outerClass} flex items-center justify-center bg-gradient-to-br from-zinc-100 to-zinc-200 text-zinc-400`}
    >
      <Archive className={variant === "inline" ? "size-4" : "size-8"} />
    </div>
  );
}