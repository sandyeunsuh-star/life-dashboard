"use client";

import { Search, X } from "lucide-react";
import { createElement, useMemo, useState } from "react";

import {
  TIDY_ICON_CATALOG,
  tidyLucideIcon,
} from "@/lib/tidy/icon-catalog";
import { TIDY_CATEGORY_COLORS, type TidyCategoryColor } from "@/lib/supabase/types/tidy-category";

const EMOJIS = [
  "🧹", "🧺", "🗑️", "🪴", "🍳", "🧼", "📦", "🧵",
  "📚", "💻", "🛠️", "🐾", "✨", "💚", "🕯️", "🛒",
];

type TidyIconPickerProps = {
  iconKey: string;
  colorToken: TidyCategoryColor;
  onChange: (selection: { icon_key: string; color_token: TidyCategoryColor }) => void;
};

function colorClasses(colorToken: TidyCategoryColor) {
  return TIDY_CATEGORY_COLORS.find((color) => color.token === colorToken)?.className
    ?? TIDY_CATEGORY_COLORS[0]!.className;
}

function isSingleEmoji(value: string) {
  return /^\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?)*$/u.test(value);
}

export function TidyIconBadge({
  iconKey,
  colorToken,
  size = "md",
}: {
  iconKey: string;
  colorToken: TidyCategoryColor;
  size?: "xs" | "sm" | "md";
}) {
  const sizeClass =
    size === "xs"
      ? "size-6 text-xs"
      : size === "sm"
        ? "size-7 text-sm"
        : "size-9 text-base";
  const iconClass =
    size === "xs" ? "size-3" : size === "sm" ? "size-3.5" : "size-4";
  const emoji = iconKey.startsWith("emoji:") ? iconKey.slice(6) : null;
  const Icon = emoji ? null : tidyLucideIcon(iconKey) ?? tidyLucideIcon("sparkles");
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full border ${colorClasses(colorToken)} ${sizeClass}`}>
      {emoji ? emoji : Icon ? createElement(Icon, { className: iconClass, "aria-hidden": true }) : null}
    </span>
  );
}

export function TidyIconPicker({
  iconKey,
  colorToken,
  onChange,
}: TidyIconPickerProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"icons" | "emoji">("icons");
  const [search, setSearch] = useState("");
  const [customEmoji, setCustomEmoji] = useState("");
  const selectedColor = colorClasses(colorToken);
  const filteredGroups = useMemo(() => {
    const query = search.trim().toLowerCase();
    return TIDY_ICON_CATALOG
      .filter(
        (entry) =>
          !query ||
          `${entry.name} ${entry.key} ${entry.group} ${entry.keywords ?? ""}`
            .toLowerCase()
            .includes(query),
      )
      .reduce<{ label: string; entries: typeof TIDY_ICON_CATALOG }[]>((groups, entry) => {
        let group = groups.find((candidate) => candidate.label === entry.group);
        if (!group) {
          group = { label: entry.group, entries: [] };
          groups.push(group);
        }
        group.entries.push(entry);
        return groups;
      }, []);
  }, [search]);

  function chooseIcon(key: string) {
    onChange({ icon_key: key, color_token: colorToken });
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-2 text-sm text-zinc-800 hover:bg-zinc-50`}
        aria-label="Choose icon and pastel color"
      >
        <TidyIconBadge iconKey={iconKey} colorToken={colorToken} size="sm" />
        <span className="capitalize">{iconKey.startsWith("emoji:") ? "Emoji" : iconKey.replaceAll("-", " ")}</span>
      </button>
      {open ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6">
          <button
            type="button"
            className="absolute inset-0 bg-zinc-950/30"
            aria-label="Close icon picker"
            onClick={() => setOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Choose an icon category"
            className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-zinc-100 px-4 py-3 sm:px-5">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900">Choose icon &amp; color</h2>
                <p className="mt-0.5 text-xs text-zinc-500">Preview updates as you make a selection.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100" aria-label="Close">
                <X className="size-4" />
              </button>
            </header>
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-zinc-50 p-3">
                <div className="flex items-center gap-2">
                  <TidyIconBadge iconKey={iconKey} colorToken={colorToken} />
                  <span className="text-xs font-medium text-zinc-600">Live preview</span>
                </div>
                <div className="flex flex-wrap gap-1.5" aria-label="Pastel pill color">
                  {TIDY_CATEGORY_COLORS.map((color) => (
                    <button
                      key={color.token}
                      type="button"
                      onClick={() => onChange({ icon_key: iconKey, color_token: color.token })}
                      className={`size-6 rounded-full border ${color.className} ${color.token === colorToken ? "ring-2 ring-zinc-900 ring-offset-1" : ""}`}
                      aria-label={`${color.label} color`}
                      aria-pressed={color.token === colorToken}
                    />
                  ))}
                </div>
              </div>
              <div className="flex gap-2 border-b border-zinc-100">
                {(["icons", "emoji"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setTab(value)}
                    className={`border-b-2 px-3 py-2 text-sm font-medium capitalize ${tab === value ? "border-zinc-900 text-zinc-900" : "border-transparent text-zinc-500"}`}
                    aria-pressed={tab === value}
                  >
                    {value}
                  </button>
                ))}
              </div>
              {tab === "icons" ? (
                <>
                  <label className="relative block">
                    <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search icons... e.g., trash, plant, laundry, kitchen, craft, tech"
                      className="h-10 w-full rounded-lg border border-zinc-200 pl-9 pr-3 text-sm outline-none focus:border-zinc-400"
                    />
                  </label>
                  <div className="space-y-4">
                    {filteredGroups.map((group) => (
                      <section key={group.label}>
                        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{group.label}</h3>
                        <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8">
                          {group.entries.map(({ icon: Icon, key, name }) => (
                            <button
                              key={`${group.label}-${key}`}
                              type="button"
                              title={name}
                              onClick={() => chooseIcon(key)}
                              className={`flex flex-col items-center gap-1 rounded-lg border p-2 ${key === iconKey ? `${selectedColor} ring-1 ring-zinc-700` : "border-zinc-100 text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50"}`}
                            >
                              <Icon className="size-4" aria-hidden />
                              <span className="w-full truncate text-[9px]">{name}</span>
                            </button>
                          ))}
                        </div>
                      </section>
                    ))}
                    {filteredGroups.length === 0 ? <p className="py-8 text-center text-sm text-zinc-500">No matching icons. Try another search.</p> : null}
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                    {EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => chooseIcon(`emoji:${emoji}`)}
                        className={`flex h-12 items-center justify-center rounded-xl border text-2xl ${iconKey === `emoji:${emoji}` ? `${selectedColor} ring-1 ring-zinc-700` : "border-zinc-200 hover:bg-zinc-50"}`}
                        aria-label={`Choose ${emoji}`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                  <label className="block text-xs font-medium text-zinc-600">
                    Custom single emoji
                    <div className="mt-1 flex gap-2">
                      <input
                        value={customEmoji}
                        onChange={(event) => setCustomEmoji(event.target.value)}
                        placeholder="Paste one emoji"
                        className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-200 px-3 text-lg outline-none focus:border-zinc-400"
                      />
                      <button
                        type="button"
                        disabled={!isSingleEmoji(customEmoji)}
                        onClick={() => chooseIcon(`emoji:${customEmoji}`)}
                        className="rounded-lg bg-zinc-900 px-3 text-sm font-medium text-white disabled:opacity-40"
                      >
                        Use emoji
                      </button>
                    </div>
                  </label>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
