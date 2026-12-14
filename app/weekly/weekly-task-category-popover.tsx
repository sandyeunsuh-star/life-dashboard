"use client";

import { CircleDashed } from "lucide-react";
import { useState } from "react";

import { TidyIconBadge } from "@/app/tidy-guild/tidy-icon-picker";
import type { TidyCategory } from "@/lib/supabase/types/tidy-category";

type WeeklyTaskCategoryPopoverProps = {
  categories: TidyCategory[];
  value: string | null;
  onChange: (categoryId: string | null, category?: TidyCategory) => void;
};

export function WeeklyTaskCategoryPopover({
  categories,
  value,
  onChange,
}: WeeklyTaskCategoryPopoverProps) {
  const [open, setOpen] = useState(false);
  const selected = value
    ? (categories.find((category) => category.id === value) ?? null)
    : null;

  if (!categories.length) return null;

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-400"
        aria-label={
          selected
            ? `Category: ${selected.label}. Choose category`
            : "No category. Choose category"
        }
        aria-expanded={open}
      >
        {selected ? (
          <TidyIconBadge
            iconKey={selected.icon_key}
            colorToken={selected.color_token}
            size="xs"
          />
        ) : (
          <span className="inline-flex size-6 items-center justify-center rounded-full border border-dashed border-zinc-300/90 bg-zinc-50/80 text-zinc-400">
            <CircleDashed className="size-3.5" aria-hidden />
          </span>
        )}
      </button>
      {open ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40"
            aria-label="Close category picker"
            onClick={() => setOpen(false)}
          />
          <div className="absolute left-0 top-full z-50 mt-1 max-h-56 w-52 overflow-y-auto rounded-lg border border-zinc-200 bg-white p-1 shadow-lg">
            {value ? (
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  setOpen(false);
                }}
                className="mb-1 flex w-full items-center gap-2 rounded-md border-b border-zinc-100 px-2 py-1.5 text-left text-sm text-zinc-600 hover:bg-zinc-50"
              >
                <span className="inline-flex size-6 items-center justify-center rounded-full border border-dashed border-zinc-300 bg-zinc-50">
                  <CircleDashed className="size-3.5 text-zinc-400" />
                </span>
                Clear category
              </button>
            ) : null}
            {categories.map((category) => {
              const isSelected = category.id === value;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => {
                    onChange(category.id, category);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${
                    isSelected
                      ? "bg-zinc-100 font-medium text-zinc-900"
                      : "text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  <TidyIconBadge
                    iconKey={category.icon_key}
                    colorToken={category.color_token}
                    size="xs"
                  />
                  <span className="min-w-0 truncate">{category.label}</span>
                </button>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
}