"use client";

export type LedgerView = "monthly" | "payoff";

type Props = {
  value: LedgerView;
  onChange: (view: LedgerView) => void;
};

export function LedgerViewSwitcher({ value, onChange }: Props) {
  return (
    <div
      className="inline-flex rounded-full border border-zinc-200 bg-zinc-50 p-0.5"
      role="tablist"
      aria-label="Ledger views"
    >
      <button
        type="button"
        role="tab"
        aria-selected={value === "monthly"}
        onClick={() => onChange("monthly")}
        className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
          value === "monthly"
            ? "bg-white text-zinc-900 shadow-sm"
            : "text-zinc-600 hover:text-zinc-900"
        }`}
      >
        Monthly Ledger
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={value === "payoff"}
        onClick={() => onChange("payoff")}
        className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
          value === "payoff"
            ? "bg-white text-zinc-900 shadow-sm"
            : "text-zinc-600 hover:text-zinc-900"
        }`}
      >
        Payoff
      </button>
    </div>
  );
}