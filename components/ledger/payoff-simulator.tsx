"use client";

import { useMemo, useState } from "react";

import { formatKrw } from "@/components/ledger/format-krw";
import { simulateExtraPrincipal, todayIsoDate } from "@/lib/ledger/amortization";
import type {
  LedgerPayoffInterestDividend,
  LedgerPayoffLoan,
  LedgerPayoffPayment,
} from "@/lib/supabase/types/ledger-payoff";

const PRESETS = [100_000, 300_000, 500_000, 1_000_000];

type Props = {
  loan: LedgerPayoffLoan;
  payments: LedgerPayoffPayment[];
  maskAmounts: boolean;
  onLogPayment: (input: {
    extra_principal: number;
    interest_dividend_choice: LedgerPayoffInterestDividend;
    sync_linked_ledger: boolean;
  }) => Promise<boolean>;
  busy?: boolean;
};

export function PayoffSimulator({
  loan,
  payments,
  maskAmounts,
  onLogPayment,
  busy,
}: Props) {
  const [extra, setExtra] = useState(300_000);
  const [dividend, setDividend] =
    useState<LedgerPayoffInterestDividend>("reapply");
  const [syncLedger, setSyncLedger] = useState(Boolean(loan.linked_ledger_item_id));

  const simulation = useMemo(
    () =>
      simulateExtraPrincipal(
        loan,
        payments,
        extra,
        todayIsoDate(),
        dividend === "reapply",
      ),
    [loan, payments, extra, dividend],
  );

  const reapplySim = useMemo(
    () =>
      simulateExtraPrincipal(loan, payments, extra, todayIsoDate(), true),
    [loan, payments, extra],
  );

  const keepSim = useMemo(
    () =>
      simulateExtraPrincipal(loan, payments, extra, todayIsoDate(), false),
    [loan, payments, extra],
  );

  const maxSlider = Math.max(loan.current_principal, 1_000_000);

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <h3 className="font-serif text-lg text-zinc-900">What-if extra principal</h3>
      <p className="mt-1 text-xs text-zinc-500">
        Slider updates months saved, fees, and net interest saved in real time.
      </p>

      <div className="mt-4">
        <input
          type="range"
          min={0}
          max={maxSlider}
          step={10_000}
          value={extra}
          onChange={(e) => setExtra(Number(e.target.value))}
          className="w-full accent-emerald-600"
          aria-label="Extra principal amount"
        />
        <p className="mt-2 text-center text-sm font-medium tabular-nums text-zinc-800">
          +{formatKrw(extra, maskAmounts)}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => setExtra(preset)}
            className="rounded-full border border-zinc-200 px-3 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            +{formatKrw(preset, maskAmounts)}
          </button>
        ))}
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div className="rounded-xl bg-zinc-50 px-3 py-2">
          <dt className="text-xs text-zinc-500">Months shaved</dt>
          <dd className="font-semibold tabular-nums text-zinc-900">
            {simulation.monthsShavedOff.toFixed(1)}
          </dd>
        </div>
        <div className="rounded-xl bg-zinc-50 px-3 py-2">
          <dt className="text-xs text-zinc-500">Gross interest saved</dt>
          <dd className="font-semibold tabular-nums text-zinc-900">
            {formatKrw(simulation.grossInterestSaved, maskAmounts)}
          </dd>
        </div>
        <div className="rounded-xl bg-zinc-50 px-3 py-2">
          <dt className="text-xs text-zinc-500">Prepayment fee</dt>
          <dd className="font-semibold tabular-nums text-amber-800">
            {formatKrw(simulation.estimatedPrepaymentFee, maskAmounts)}
          </dd>
        </div>
        <div className="rounded-xl bg-emerald-50 px-3 py-2">
          <dt className="text-xs text-emerald-800">Net interest saved</dt>
          <dd className="font-semibold tabular-nums text-emerald-900">
            {formatKrw(simulation.netInterestSaved, maskAmounts)}
          </dd>
        </div>
      </dl>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setDividend("reapply")}
          className={`rounded-xl border p-3 text-left text-sm transition ${
            dividend === "reapply"
              ? "border-emerald-300 bg-emerald-50"
              : "border-zinc-200 hover:bg-zinc-50"
          }`}
        >
          <p className="font-medium text-zinc-900">Re-apply interest saved</p>
          <p className="mt-1 text-xs text-zinc-600">
            Projects balance after rolling{" "}
            {formatKrw(reapplySim.netInterestSaved, maskAmounts)} into principal.
          </p>
          <p className="mt-2 text-xs font-medium text-emerald-800">
            Ending balance ≈ {formatKrw(reapplySim.reapplyEndingBalance, maskAmounts)}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setDividend("joy_vault")}
          className={`rounded-xl border p-3 text-left text-sm transition ${
            dividend === "joy_vault"
              ? "border-violet-300 bg-violet-50"
              : "border-zinc-200 hover:bg-zinc-50"
          }`}
        >
          <p className="font-medium text-zinc-900">Keep for Joy &amp; Vault</p>
          <p className="mt-1 text-xs text-zinc-600">
            Allocates{" "}
            {formatKrw(keepSim.keepDividendInterest, maskAmounts)} mentally to
            joy instead of the loan.
          </p>
          <p className="mt-2 text-xs font-medium text-violet-800">
            Loan balance unchanged by dividend choice
          </p>
        </button>
      </div>

      {loan.linked_ledger_item_id ? (
        <label className="mt-4 flex items-center gap-2 text-sm text-zinc-700">
          <input
            type="checkbox"
            checked={syncLedger}
            onChange={(e) => setSyncLedger(e.target.checked)}
            className="size-4 rounded border-zinc-300"
          />
          Sync payment total to linked Ledger line item
        </label>
      ) : null}

      <button
        type="button"
        disabled={busy || extra <= 0}
        onClick={() =>
          onLogPayment({
            extra_principal: extra,
            interest_dividend_choice: dividend,
            sync_linked_ledger: syncLedger,
          })
        }
        className="mt-5 w-full rounded-xl bg-zinc-900 py-3 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
      >
        {busy ? "Logging…" : "Log payment / extra principal"}
      </button>
    </section>
  );
}