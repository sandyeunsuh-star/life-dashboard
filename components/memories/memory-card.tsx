import { Star } from "lucide-react";

import { MemoryTagPill } from "@/components/memories/memory-tag-pill";
import type { LifeMemoryRow, LifeMemoryTagRow } from "@/lib/supabase/types/memories";

export function MemoryCard({
  memory,
  tagsByName,
  onOpen,
}: {
  memory: LifeMemoryRow;
  tagsByName: Map<string, LifeMemoryTagRow>;
  onOpen: () => void;
}) {
  const preview = memory.story?.trim() ?? "";

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-stone-200 bg-[#FFFCF8] text-left shadow-sm transition hover:border-stone-300 hover:shadow-md"
    >
      {memory.photo_url ? (
        <div className="relative aspect-[16/10] overflow-hidden border-b border-stone-100 bg-stone-100">
          <img
            src={memory.photo_url}
            alt=""
            loading="lazy"
            className="size-full object-cover transition duration-300 group-hover:scale-[1.02]"
          />
        </div>
      ) : null}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          {memory.era_label ? (
            <span className="font-mono text-[10px] tracking-[0.14em] text-stone-500 uppercase">
              {memory.era_label}
            </span>
          ) : (
            <span />
          )}
          {memory.is_favorite ? (
            <Star
              className="size-4 shrink-0 fill-amber-400 text-amber-500"
              aria-label="Favorite"
            />
          ) : null}
        </div>
        <h3 className="mt-2 font-serif text-lg font-medium leading-snug text-stone-900">
          {memory.title}
        </h3>
        {memory.memory_date ? (
          <time className="mt-1 text-xs text-stone-500">{memory.memory_date}</time>
        ) : null}
        {preview ? (
          <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-stone-600">
            {preview}
          </p>
        ) : (
          <p className="mt-3 text-sm italic text-stone-400">A story waiting to be told.</p>
        )}
        {memory.tags.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {memory.tags.map((tag) => {
              const meta = tagsByName.get(tag);
              return (
                <MemoryTagPill
                  key={tag}
                  name={tag}
                  colorToken={meta?.color_token ?? "stone"}
                />
              );
            })}
          </div>
        ) : null}
      </div>
    </button>
  );
}