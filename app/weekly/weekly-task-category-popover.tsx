"use client";

import { useState } from "react";

import { TidyIconBadge } from "@/app/tidy-guild/tidy-icon-picker";
import type { TidyCategory } from "@/lib/supabase/types/tidy-category";

type WeeklyTaskCategoryPopoverProps = {
  categories: TidyCategory[];
  value: string;
  onChange: (categoryId: string, category?: TidyCategory) => void;
};

export function WeeklyTaskCategoryPopover({
  categories,
  value,
  onChange,
}: WeeklyTaskCategoryPopoverProps) {
  const [open, setOpen] = useState(false);
  const selected =
    categories.find((category) => category.id === value) ?? categories[0];

  if (!selected) return null;

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-zinc-400"
        aria-label={`Category: ${selected.label}. Choose category`}
        aria-expanded={open}
      >
        <TidyIconBadge
          iconKey={selected.icon_key}
          colorToken={selected.color_token}
          size="xs"
        />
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