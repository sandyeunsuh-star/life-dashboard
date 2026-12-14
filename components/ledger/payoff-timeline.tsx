"use client";

import { Flag } from "lucide-react";

import { formatPercent } from "@/components/ledger/format-krw";
import type { LoanPayoffInsights } from "@/lib/ledger/amortization";
import { milestoneTrackPercent } from "@/lib/ledger/amortization";
import type {
  LedgerPayoffLoan,
  LedgerPayoffMilestone,
} from "@/lib/supabase/types/ledger-payoff";

type Props = {
  loan: LedgerPayoffLoan;
  insights: LoanPayoffInsights;
  milestones: LedgerPayoffMilestone[];
  onEditMilestones: () => void;
};

export function PayoffTimeline({
  loan,
  insights,
  milestones,
  onEditMilestones,
}: Props) {
  const actualPct = insights.percentPaid;
  const baselinePct = insights.baselinePercentPaid;
  const ahead = insights.monthsAhead;

  return (
    <section className="rounded-2xl border border-zinc-200 bg-gradient-to-b from-white to-zinc-50/80 p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl text-zinc-900">Payoff journey</h2>
          <p className="text-xs text-zinc-500">
            Start → debt-free · {formatPercent(actualPct)} principal retired
          </p>
        </div>
        <button
          type="button"
          onClick={onEditMilestones}
          className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
        >
          Edit milestones
        </button>
      </div>

      <div className="relative pt-10 pb-6">
        <div
          className="relative h-3 w-full overflow-hidden rounded-full bg-zinc-200/80"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(actualPct * 100)}
          aria-label="Principal paid progress"
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all"
            style={{ width: `${Math.min(100, actualPct * 100)}%` }}
          />
          {baselinePct < actualPct ? (
            <div
              className="absolute inset-y-0 w-0.5 bg-zinc-400/90"
              style={{ left: `${Math.min(100, baselinePct * 100)}%` }}
              title="Baseline schedule today"
            />
          ) : null}
        </div>

        <div
          className="absolute top-1 flex -translate-x-1/2 flex-col items-center"
          style={{ left: `${Math.min(98, Math.max(2, baselinePct * 100))}%` }}
        >
          <span className="rounded-full border border-dashed border-zinc-400 bg-white px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Baseline
          </span>
          <span className="mt-1 size-2.5 rounded-full border-2 border-zinc-400 bg-white shadow-sm" />
        </div>

        <div
          className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
          style={{ left: `${Math.min(98, Math.max(2, actualPct * 100))}%` }}
        >
          {ahead > 0 ? (
            <span className="mb-1 whitespace-nowrap rounded-full bg-emerald-700 px-2.5 py-1 text-[11px] font-medium text-white shadow-sm">
              {ahead.toFixed(1)} mo ahead
              {insights.acceleratedDebtFreeMonth
                ? ` · ${insights.acceleratedDebtFreeMonth}`
                : ""}
            </span>
          ) : (
            <span className="mb-1 rounded-full bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-white">
              You are here
            </span>
          )}
          <span className="size-3.5 rounded-full border-2 border-emerald-700 bg-emerald-500 shadow-md ring-4 ring-emerald-100" />
        </div>

        {milestones.map((milestone) => {
          const track = milestoneTrackPercent(
            milestone,
            loan.original_principal,
          );
          return (
            <button
              key={milestone.id}
              type="button"
              onClick={onEditMilestones}
              className="absolute top-6 flex -translate-x-1/2 flex-col items-center"
              style={{ left: `${Math.min(98, Math.max(2, track * 100))}%` }}
              title={milestone.title}
            >
              <Flag
                className={`size-4 ${
                  milestone.achieved_at ? "text-amber-500" : "text-zinc-400"
                }`}
                aria-hidden
              />
              <span className="mt-0.5 max-w-16 truncate text-[9px] text-zinc-500">
                {milestone.title}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex justify-between text-[10px] uppercase tracking-wider text-zinc-400">
        <span>0% · {loan.start_date.slice(0, 7)}</span>
        <span>
          100% ·{" "}
          {insights.acceleratedDebtFreeMonth ??
            insights.baselineDebtFreeMonth ??
            "target"}
        </span>
      </div>
    </section>
  );
}