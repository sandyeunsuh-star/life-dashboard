"use client";

import { useState } from "react";

import { TIDY_GUILD_DISPLAY_NAME } from "@/lib/navigation/display-labels";
import { WEEKLY_TIDY_POINT_PRESETS } from "@/lib/weekly/constants";
import { weeklyTaskPoints } from "@/lib/weekly/task-points";

export function WeeklyTaskPointsBadge({ points }: { points: number }) {
  if (points <= 0) return null;
  return (
    <span className="shrink-0 rounded-full border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-700">
      +{points} pts
    </span>
  );
}

export function WeeklyAnytimeClaimBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="shrink-0 rounded-full border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-900">
      ×{count}
    </span>
  );
}

type WeeklyTaskPointsPickerProps = {
  value: number;
  onChange: (points: number) => void;
  /** When true, the pill stays visible (e.g. Weekly template modal). */
  alwaysVisible?: boolean;
};

export function WeeklyTaskPointsPicker({
  value,
  onChange,
  alwaysVisible = false,
}: WeeklyTaskPointsPickerProps) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState("");

  const activePreset =
    WEEKLY_TIDY_POINT_PRESETS.includes(
      value as (typeof WEEKLY_TIDY_POINT_PRESETS)[number],
    )
      ? value
      : null;

  function applyCustom() {
    if (custom === "") return;
    const n = Math.max(0, Number.parseInt(custom, 10) || 0);
    setCustom(String(n));
    onChange(n);
    setOpen(false);
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 ${
          alwaysVisible
            ? "opacity-100"
            : "opacity-100 md:opacity-0 md:group-hover:opacity-100"
        }`}
        aria-label={`${TIDY_GUILD_DISPLAY_NAME} points`}
      >
        {value > 0 ? `+${value} pts` : "Pts"}
      </button>
      {open ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40"
            aria-label="Close"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 top-6 z-50 w-[11.5rem] rounded-lg border border-zinc-200 bg-white p-2 shadow-lg">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
              {TIDY_GUILD_DISPLAY_NAME}
            </p>
            <div className="grid grid-cols-4 gap-1">
              {WEEKLY_TIDY_POINT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    onChange(preset);
                    setCustom("");
                    setOpen(false);
                  }}
                  className={`min-w-0 rounded-full border px-1 py-0.5 text-[10px] font-medium ${
                    (activePreset === preset && custom === "") ||
                    (preset === 0 && value === 0)
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-200 text-zinc-800 hover:bg-zinc-50"
                  }`}
                >
                  {preset === 0 ? "None" : `+${preset}`}
                </button>
              ))}
            </div>
            <form
              className="mt-2 flex min-w-0 items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                applyCustom();
              }}
            >
              <input
                type="number"
                min={0}
                placeholder="Custom"
                value={custom}
                onChange={(e) => {
                  const next = e.target.value;
                  if (/^\d*$/.test(next)) setCustom(next);
                }}
                className="h-8 min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 outline-none ring-zinc-400 focus:border-zinc-400 focus:ring-2"
              />
              <button
                type="submit"
                disabled={custom === ""}
                className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 px-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-40"
                aria-label="Apply custom points"
              >
                ↵
              </button>
            </form>
          </div>
        </>
      ) : null}
    </div>
  );
}

export { weeklyTaskPoints };