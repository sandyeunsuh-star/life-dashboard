"use client";

import { SEOUL_LINES } from "@/lib/adventures/lines";
import type { AdventureRow } from "@/lib/supabase/types/adventures";

export function LineBadges({ entry }: { entry: AdventureRow }) {
  const lines = entry.subway_lines?.length
    ? entry.subway_lines
    : entry.subway_line
      ? [entry.subway_line]
      : [];

  return (
    <span className="flex items-center gap-1.5">
      {lines.map((lineName) => {
        const line = SEOUL_LINES.find((item) => item.name === lineName);
        return (
          <span
            key={lineName}
            title={lineName}
            className="flex size-7 shrink-0 items-center justify-center rounded-full border border-white/80 text-[10px] font-semibold text-white shadow-sm"
            style={{ backgroundColor: line?.color ?? entry.line_color }}
          >
            {line?.short ?? "?"}
          </span>
        );
      })}
    </span>
  );
}
