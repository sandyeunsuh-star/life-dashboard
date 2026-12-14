"use client";

import { Leaf } from "lucide-react";
import { useState } from "react";

import type { LedgerPayoffCalmPrefs } from "@/lib/supabase/types/ledger-payoff";

type Props = {
  prefs: LedgerPayoffCalmPrefs;
  onChange: (prefs: LedgerPayoffCalmPrefs) => void;
  disabled?: boolean;
};

const SWITCHES: Array<{
  key: keyof LedgerPayoffCalmPrefs;
  label: string;
  hint: string;
}> = [
  {
    key: "showRemainingBalance",
    label: "Show remaining balance",
    hint: "Off highlights principal paid off and months ahead.",
  },
  {
    key: "showRemainingLifetimeInterest",
    label: "Show remaining lifetime interest",
    hint: "Off keeps interest saved visible only.",
  },
  {
    key: "showOriginalPayoffDate",
    label: "Show original payoff date",
    hint: "Off shows only your accelerated target.",
  },
  {
    key: "showFullAmortizationSchedule",
    label: "Show full amortization schedule",
    hint: "Off keeps the multi-year table collapsed.",
  },
  {
    key: "maskKrwAmounts",
    label: "Mask KRW amounts (••••••)",
    hint: "Percentages and timeline stay visible.",
  },
];

export function PayoffCalmViewPopover({ prefs, onChange, disabled }: Props) {
  const [open, setOpen] = useState(false);

  function toggle(key: keyof LedgerPayoffCalmPrefs) {
    onChange({ ...prefs, [key]: !prefs[key] });
  }

  return (
    <div className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-xs font-medium text-emerald-900 transition hover:bg-emerald-50 disabled:opacity-50"
        aria-expanded={open}
      >
        <Leaf className="size-3.5" aria-hidden />
        Calm View
      </button>
      {open ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40"
            aria-label="Close Calm View"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 top-full z-50 mt-2 w-80 rounded-xl border border-zinc-200 bg-white p-4 shadow-lg">
            <p className="text-sm font-medium text-zinc-900">Calm View</p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-600">
              Independent visibility toggles — tune what you see without changing
              the math.
            </p>
            <ul className="mt-3 space-y-3">
              {SWITCHES.map((item) => (
                <li key={item.key}>
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 rounded border-zinc-300"
                      checked={prefs[item.key]}
                      onChange={() => toggle(item.key)}
                    />
                    <span>
                      <span className="block text-sm text-zinc-800">
                        {item.label}
                      </span>
                      <span className="block text-xs text-zinc-500">
                        {item.hint}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : null}
    </div>
  );
}