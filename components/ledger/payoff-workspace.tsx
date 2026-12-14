"use client";

import { Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

import { formatKrw, formatPercent } from "@/components/ledger/format-krw";
import { PayoffCalmViewPopover } from "@/components/ledger/payoff-calm-view-popover";
import {
  PayoffLoanModal,
  type PayoffLoanFormValues,
} from "@/components/ledger/payoff-loan-modal";
import {
  PayoffMilestonesModal,
  type MilestoneDraft,
} from "@/components/ledger/payoff-milestones-modal";
import { PayoffScheduleTable } from "@/components/ledger/payoff-schedule-table";
import { PayoffSimulator } from "@/components/ledger/payoff-simulator";
import { PayoffTimeline } from "@/components/ledger/payoff-timeline";
import {
  buildScheduleWithActualPayments,
  computePayoffInsights,
} from "@/lib/ledger/amortization";
import type { AmortizationScheduleRow } from "@/lib/ledger/amortization";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import {
  deleteLedgerPayoffLoan,
  fetchLedgerPayoffSnapshot,
  logLedgerPayoffPayment,
  replaceLedgerPayoffMilestones,
  saveLedgerPayoffCalmPrefs,
  upsertLedgerPayoffLoan,
  upsertLedgerPayoffScheduleOverride,
} from "@/lib/supabase/queries/ledger";
import type { LedgerItem } from "@/lib/supabase/types/ledger";
import type {
  LedgerPayoffCalmPrefs,
  LedgerPayoffLoan,
  LedgerPayoffMilestone,
  LedgerPayoffPayment,
  LedgerPayoffSnapshot,
} from "@/lib/supabase/types/ledger-payoff";
import { revalidateAfterTidyPoints } from "@/lib/tidy/revalidate-after-points";

type Props = {
  initial: LedgerPayoffSnapshot;
  ledgerItems: LedgerItem[];
};

export function PayoffWorkspace({ initial, ledgerItems }: Props) {
  const supabase = useMemo(() => createBrowserClientInstance(), []);
  const [loans, setLoans] = useState(initial.loans);
  const [milestones, setMilestones] = useState(initial.milestones);
  const [payments, setPayments] = useState(initial.payments);
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(
    initial.loans[0]?.id ?? null,
  );
  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState<LedgerPayoffLoan | null>(null);
  const [milestonesOpen, setMilestonesOpen] = useState(false);
  const [overrideRow, setOverrideRow] = useState<AmortizationScheduleRow | null>(
    null,
  );
  const [overridePrincipal, setOverridePrincipal] = useState("");
  const [overrideInterest, setOverrideInterest] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const loan = loans.find((row) => row.id === selectedLoanId) ?? loans[0] ?? null;

  const loanMilestones = useMemo(
    () =>
      loan
        ? milestones.filter((milestone) => milestone.loan_id === loan.id)
        : [],
    [loan, milestones],
  );

  const loanPayments = useMemo(
    () =>
      loan ? payments.filter((payment) => payment.loan_id === loan.id) : [],
    [loan, payments],
  );

  const insights = useMemo(
    () => (loan ? computePayoffInsights(loan, loanPayments) : null),
    [loan, loanPayments],
  );

  const schedule = useMemo(
    () =>
      loan ? buildScheduleWithActualPayments(loan, loanPayments) : [],
    [loan, loanPayments],
  );

  const prefs = loan?.calm_prefs;
  const mask = prefs?.maskKrwAmounts ?? false;

  function report(error: unknown) {
    setErrorMessage(
      error && typeof error === "object" && "message" in error
        ? formatSupabaseError(error as { message: string })
        : "Something went wrong. Please try again.",
    );
  }

  function celebrate(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 4200);
  }

  async function refreshPayoff() {
    const result = await fetchLedgerPayoffSnapshot(supabase);
    if (result.error) {
      report(result.error);
      return;
    }
    if (result.data) {
      setLoans(result.data.loans);
      setMilestones(result.data.milestones);
      setPayments(result.data.payments);
    }
  }

  async function saveLoanForm(values: PayoffLoanFormValues) {
    setErrorMessage("");
    const parseNum = (v: string) => Number(v.replaceAll(",", ""));
    const result = await upsertLedgerPayoffLoan(supabase, {
      id: values.id,
      name: values.name,
      linked_ledger_item_id: values.linked_ledger_item_id,
      amortization_type: values.amortization_type,
      original_principal: parseNum(values.original_principal),
      current_principal: parseNum(values.current_principal),
      annual_interest_rate: Number(values.annual_interest_rate),
      term_months: parseNum(values.term_months),
      start_date: values.start_date,
      payment_day_of_month: Number(values.payment_day_of_month),
      interest_basis: values.interest_basis,
      custom_monthly_payment: values.custom_monthly_payment
        ? parseNum(values.custom_monthly_payment)
        : null,
      prepayment_fee_rate: Number(values.prepayment_fee_rate),
      fee_free_after_date: values.fee_free_after_date,
    });
    if (result.error || !result.data) {
      report(result.error);
      return false;
    }
    setLoans((current) => {
      const without = current.filter((row) => row.id !== result.data!.id);
      return [...without, result.data!].sort((a, b) => a.sort_order - b.sort_order);
    });
    if (!selectedLoanId) setSelectedLoanId(result.data.id);
    return true;
  }

  async function removeLoan(id: string) {
    if (!window.confirm("Delete this loan and its payoff history?")) return;
    setBusy(true);
    const result = await deleteLedgerPayoffLoan(supabase, id);
    setBusy(false);
    if (result.error) {
      report(result.error);
      return;
    }
    setLoans((current) => current.filter((row) => row.id !== id));
    if (selectedLoanId === id) {
      setSelectedLoanId(loans.find((row) => row.id !== id)?.id ?? null);
    }
  }

  async function updateCalmPrefs(next: LedgerPayoffCalmPrefs) {
    if (!loan) return;
    const result = await saveLedgerPayoffCalmPrefs(supabase, loan.id, next);
    if (result.error || !result.data) {
      report(result.error);
      return;
    }
    setLoans((current) =>
      current.map((row) => (row.id === loan.id ? result.data! : row)),
    );
  }

  async function saveMilestones(drafts: MilestoneDraft[]) {
    if (!loan) return false;
    const achievedIds = new Set(
      loanMilestones.filter((m) => m.achieved_at).map((m) => m.id),
    );
    const payload = drafts
      .filter((draft) => draft.title.trim() && (!draft.id || !achievedIds.has(draft.id)))
      .map((draft) => ({
        id: draft.id,
        title: draft.title.trim(),
        target_remaining_balance:
          draft.targetMode === "balance"
            ? Number(draft.target_remaining_balance.replaceAll(",", ""))
            : null,
        target_percent_paid:
          draft.targetMode === "percent"
            ? Number(draft.target_percent_paid)
            : null,
        bonus_points: Number(draft.bonus_points) || 0,
      }));

    const result = await replaceLedgerPayoffMilestones(
      supabase,
      loan.id,
      payload,
    );
    if (result.error) {
      report(result.error);
      return false;
    }
    await refreshPayoff();
    return true;
  }

  async function logExtra(input: {
    extra_principal: number;
    interest_dividend_choice: "reapply" | "joy_vault";
    sync_linked_ledger: boolean;
  }) {
    if (!loan) return false;
    setBusy(true);
    const today = new Date().toISOString().slice(0, 10);
    const result = await logLedgerPayoffPayment(supabase, {
      loan_id: loan.id,
      payment_date: today,
      extra_principal: input.extra_principal,
      interest_dividend_choice: input.interest_dividend_choice,
      sync_linked_ledger: input.sync_linked_ledger,
    });
    setBusy(false);
    if (result.error || !result.data) {
      report(result.error);
      return false;
    }
    setLoans((current) =>
      current.map((row) =>
        row.id === result.data!.loan.id ? result.data!.loan : row,
      ),
    );
    setPayments((current) => [result.data!.payment, ...current]);
    if (result.data.milestoneBonuses.length) {
      await refreshPayoff();
    }
    await revalidateAfterTidyPoints();
    const milestoneText =
      result.data.milestoneBonuses.length > 0
        ? ` · ${result.data.milestoneBonuses.map((m) => m.title).join(", ")} unlocked!`
        : "";
    celebrate(
      `+${result.data.pointsAwarded} Tidy Guild pts · Extra principal logged${milestoneText}`,
    );
    return true;
  }

  async function saveOverride() {
    if (!loan || !overrideRow) return;
    setBusy(true);
    const result = await upsertLedgerPayoffScheduleOverride(supabase, {
      loan_id: loan.id,
      schedule_period: `${overrideRow.periodMonth}-01`,
      principal_amount: Number(overridePrincipal.replaceAll(",", "")),
      interest_amount: Number(overrideInterest.replaceAll(",", "")),
    });
    setBusy(false);
    if (result.error || !result.data) {
      report(result.error);
      return;
    }
    setPayments((current) => {
      const without = current.filter(
        (row) =>
          !(
            row.loan_id === loan.id &&
            row.payment_kind === "manual_override" &&
            row.schedule_period?.slice(0, 7) === overrideRow.periodMonth
          ),
      );
      return [result.data!, ...without];
    });
    setOverrideRow(null);
  }

  if (!loan || !insights || !prefs) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/80 p-10 text-center">
        <p className="font-serif text-xl text-zinc-800">No loans yet</p>
        <p className="mt-2 text-sm text-zinc-600">
          Add a loan to see your horizontal payoff timeline and what-if simulator.
        </p>
        <button
          type="button"
          onClick={() => {
            setEditingLoan(null);
            setLoanModalOpen(true);
          }}
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white"
        >
          <Plus className="size-4" />
          Add loan
        </button>
        <PayoffLoanModal
          open={loanModalOpen}
          loan={editingLoan}
          ledgerItems={ledgerItems}
          onClose={() => setLoanModalOpen(false)}
          onSave={saveLoanForm}
        />
      </div>
    );
  }

  const showRemaining = prefs.showRemainingBalance;
  const heroCards = showRemaining
    ? [
        {
          label: "Remaining balance",
          value: formatKrw(loan.current_principal, mask),
        },
        {
          label: "Interest saved (est.)",
          value: formatKrw(insights.interestSavedToDate, mask),
        },
        {
          label: prefs.showOriginalPayoffDate
            ? "Baseline payoff"
            : "Accelerated target",
          value: prefs.showOriginalPayoffDate
            ? (insights.baselineDebtFreeMonth ?? "—")
            : (insights.acceleratedDebtFreeMonth ?? "—"),
        },
        {
          label: prefs.showRemainingLifetimeInterest
            ? "Remaining interest"
            : "Months ahead",
          value: prefs.showRemainingLifetimeInterest
            ? formatKrw(insights.remainingLifetimeInterest, mask)
            : `${insights.monthsAhead.toFixed(1)} mo`,
        },
      ]
    : [
        {
          label: "Principal paid off",
          value: formatKrw(insights.principalPaidOff, mask),
        },
        {
          label: "Months ahead",
          value: `${insights.monthsAhead.toFixed(1)} mo`,
        },
        {
          label: "Net interest saved",
          value: formatKrw(insights.interestSavedToDate, mask),
        },
        {
          label: "Progress",
          value: formatPercent(insights.percentPaid),
        },
      ];

  return (
    <div className="space-y-5">
      {errorMessage ? (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {errorMessage}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {loans.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => setSelectedLoanId(row.id)}
              className={`rounded-full px-3 py-1.5 text-sm ${
                row.id === loan.id
                  ? "bg-zinc-900 text-white"
                  : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              {row.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setEditingLoan(null);
              setLoanModalOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-zinc-300 px-3 py-1.5 text-sm text-zinc-600 hover:border-zinc-400"
          >
            <Plus className="size-3.5" />
            Add
          </button>
        </div>
        <div className="flex items-center gap-2">
          <PayoffCalmViewPopover
            prefs={prefs}
            onChange={(next) => void updateCalmPrefs(next)}
          />
          <button
            type="button"
            onClick={() => {
              setEditingLoan(loan);
              setLoanModalOpen(true);
            }}
            className="rounded-lg border border-zinc-200 p-2 text-zinc-600 hover:bg-zinc-50"
            aria-label="Edit loan"
          >
            <Pencil className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => void removeLoan(loan.id)}
            className="rounded-lg border border-zinc-200 p-2 text-zinc-600 hover:bg-rose-50 hover:text-rose-700"
            aria-label="Delete loan"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {heroCards.map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-zinc-200 bg-white px-4 py-3 shadow-sm"
          >
            <p className="text-xs text-zinc-500">{card.label}</p>
            <p className="mt-1 font-serif text-xl tabular-nums text-zinc-900">
              {card.value}
            </p>
          </div>
        ))}
      </div>

      <PayoffTimeline
        loan={loan}
        insights={insights}
        milestones={loanMilestones}
        onEditMilestones={() => setMilestonesOpen(true)}
      />

      <PayoffSimulator
        loan={loan}
        payments={loanPayments}
        maskAmounts={mask}
        busy={busy}
        onLogPayment={logExtra}
      />

      <PayoffScheduleTable
        rows={schedule}
        maskAmounts={mask}
        collapsed={!prefs.showFullAmortizationSchedule}
        onToggleCollapsed={() =>
          void updateCalmPrefs({
            ...prefs,
            showFullAmortizationSchedule: !prefs.showFullAmortizationSchedule,
          })
        }
        onEditRow={(row) => {
          setOverrideRow(row);
          setOverridePrincipal(String(row.principal - row.extraPrincipal));
          setOverrideInterest(String(row.interest));
        }}
      />

      <PayoffLoanModal
        open={loanModalOpen}
        loan={editingLoan}
        ledgerItems={ledgerItems}
        onClose={() => setLoanModalOpen(false)}
        onSave={saveLoanForm}
      />

      <PayoffMilestonesModal
        open={milestonesOpen}
        milestones={loanMilestones}
        onClose={() => setMilestonesOpen(false)}
        onSave={saveMilestones}
      />

      {overrideRow ? (
        <div className="fixed inset-0 z-[85] flex items-center justify-center bg-zinc-900/40 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 shadow-xl">
            <h3 className="font-serif text-lg text-zinc-900">
              Override {overrideRow.periodMonth}
            </h3>
            <label className="mt-3 block text-sm">
              Principal (KRW)
              <input
                value={overridePrincipal}
                onChange={(e) => setOverridePrincipal(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              />
            </label>
            <label className="mt-3 block text-sm">
              Interest (KRW)
              <input
                value={overrideInterest}
                onChange={(e) => setOverrideInterest(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOverrideRow(null)}
                className="rounded-lg px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveOverride()}
                className="rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white"
              >
                Save override
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-[90] flex max-w-md -translate-x-1/2 items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-medium text-emerald-900 shadow-lg"
        >
          <Sparkles className="size-4 shrink-0 text-amber-500" aria-hidden />
          {toast}
        </div>
      ) : null}
    </div>
  );
}