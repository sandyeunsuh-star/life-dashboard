"use client";

import { X } from "lucide-react";
import { useEffect, useState } from "react";

import { calculateEqualMonthlyPayment, defaultFeeFreeAfterDate } from "@/lib/ledger/amortization";
import type { LedgerItem } from "@/lib/supabase/types/ledger";
import { defaultPaymentDayOfMonth } from "@/lib/ledger/amortization";
import type {
  LedgerPayoffAmortizationType,
  LedgerPayoffInterestBasis,
  LedgerPayoffLoan,
} from "@/lib/supabase/types/ledger-payoff";

export type PayoffLoanFormValues = {
  id?: string;
  name: string;
  linked_ledger_item_id: string | null;
  amortization_type: LedgerPayoffAmortizationType;
  original_principal: string;
  current_principal: string;
  annual_interest_rate: string;
  term_months: string;
  start_date: string;
  payment_day_of_month: string;
  interest_basis: LedgerPayoffInterestBasis;
  custom_monthly_payment: string;
  prepayment_fee_rate: string;
  fee_free_after_date: string;
};

type Props = {
  open: boolean;
  loan: LedgerPayoffLoan | null;
  ledgerItems: LedgerItem[];
  onClose: () => void;
  onSave: (values: PayoffLoanFormValues) => Promise<boolean>;
};

function toForm(loan: LedgerPayoffLoan | null): PayoffLoanFormValues {
  if (!loan) {
    const today = new Date().toISOString().slice(0, 10);
    return {
      name: "",
      linked_ledger_item_id: null,
      amortization_type: "equal_monthly_payment",
      original_principal: "",
      current_principal: "",
      annual_interest_rate: "4.5",
      term_months: "360",
      start_date: today,
      payment_day_of_month: String(defaultPaymentDayOfMonth(today)),
      interest_basis: "actual_365",
      custom_monthly_payment: "",
      prepayment_fee_rate: "0",
      fee_free_after_date: defaultFeeFreeAfterDate(today),
    };
  }
  return {
    id: loan.id,
    name: loan.name,
    linked_ledger_item_id: loan.linked_ledger_item_id,
    amortization_type: loan.amortization_type,
    original_principal: String(loan.original_principal),
    current_principal: String(loan.current_principal),
    annual_interest_rate: String(loan.annual_interest_rate),
    term_months: String(loan.term_months),
    start_date: loan.start_date,
    payment_day_of_month:
      loan.payment_day_of_month != null
        ? String(loan.payment_day_of_month)
        : String(defaultPaymentDayOfMonth(loan.start_date)),
    interest_basis: loan.interest_basis ?? "actual_365",
    custom_monthly_payment:
      loan.custom_monthly_payment != null
        ? String(loan.custom_monthly_payment)
        : "",
    prepayment_fee_rate: String(loan.prepayment_fee_rate),
    fee_free_after_date: loan.fee_free_after_date,
  };
}

export function PayoffLoanModal({
  open,
  loan,
  ledgerItems,
  onClose,
  onSave,
}: Props) {
  const [form, setForm] = useState(() => toForm(loan));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setForm(toForm(loan));
  }, [open, loan]);

  if (!open) return null;

  const principal = Number(form.original_principal.replaceAll(",", ""));
  const rate = Number(form.annual_interest_rate);
  const term = Number(form.term_months);
  const estimatedPayment =
    principal > 0 && term > 0
      ? calculateEqualMonthlyPayment(principal, rate, term)
      : null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const ok = await onSave(form);
    setBusy(false);
    if (ok) onClose();
  }

  return (
  <div className="fixed inset-0 z-[80] flex items-end justify-center bg-zinc-900/40 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal
        aria-labelledby="payoff-loan-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
          <h2 id="payoff-loan-title" className="font-serif text-lg text-zinc-900">
            {loan ? "Edit loan" : "Add loan"}
          </h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-4 p-5">
          <label className="block text-sm">
            <span className="text-zinc-700">Loan name</span>
            <input
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400"
            />
          </label>

          <label className="block text-sm">
            <span className="text-zinc-700">Link to Ledger line item (optional)</span>
            <select
              value={form.linked_ledger_item_id ?? ""}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  linked_ledger_item_id: e.target.value || null,
                }))
              }
              className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400"
            >
              <option value="">None</option>
              {ledgerItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm">
            <span className="text-zinc-700">Amortization type</span>
            <select
              value={form.amortization_type}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  amortization_type: e.target.value as LedgerPayoffAmortizationType,
                }))
              }
              className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400"
            >
              <option value="equal_monthly_payment">Equal Monthly Payment</option>
              <option value="equal_principal">Equal Principal</option>
              <option value="custom">Custom</option>
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="text-zinc-700">Original principal (KRW)</span>
              <input
                required
                inputMode="numeric"
                value={form.original_principal}
                onChange={(e) =>
                  setForm((f) => ({ ...f, original_principal: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400"
              />
            </label>
            <label className="block text-sm">
              <span className="text-zinc-700">Current balance (KRW)</span>
              <input
                required
                inputMode="numeric"
                value={form.current_principal}
                onChange={(e) =>
                  setForm((f) => ({ ...f, current_principal: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="text-zinc-700">Annual rate (%)</span>
              <input
                required
                inputMode="decimal"
                value={form.annual_interest_rate}
                onChange={(e) =>
                  setForm((f) => ({ ...f, annual_interest_rate: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400"
              />
            </label>
            <label className="block text-sm">
              <span className="text-zinc-700">Term (months)</span>
              <input
                required
                inputMode="numeric"
                value={form.term_months}
                onChange={(e) =>
                  setForm((f) => ({ ...f, term_months: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400"
              />
            </label>
          </div>

          {estimatedPayment != null && form.amortization_type === "equal_monthly_payment" ? (
            <p className="rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
              Estimated equal monthly payment: ₩{estimatedPayment.toLocaleString("en-US")}
            </p>
          ) : null}

          <label className="block text-sm">
            <span className="text-zinc-700">Start date</span>
            <input
              required
              type="date"
              value={form.start_date}
              onChange={(e) => {
                const start = e.target.value;
                setForm((f) => {
                  const dayDefault = String(defaultPaymentDayOfMonth(start));
                  const dayMatchesStart =
                    f.payment_day_of_month ===
                    String(defaultPaymentDayOfMonth(f.start_date));
                  return {
                    ...f,
                    start_date: start,
                    payment_day_of_month: dayMatchesStart
                      ? dayDefault
                      : f.payment_day_of_month,
                    fee_free_after_date:
                      f.fee_free_after_date ===
                      defaultFeeFreeAfterDate(f.start_date)
                        ? defaultFeeFreeAfterDate(start)
                        : f.fee_free_after_date,
                  };
                });
              }}
              className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="text-zinc-700">Monthly payment day</span>
              <input
                required
                type="number"
                min={1}
                max={31}
                inputMode="numeric"
                value={form.payment_day_of_month}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    payment_day_of_month: e.target.value,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400"
              />
              <span className="mt-1 block text-xs text-zinc-500">
                매월 이 날짜에 상환 (예: 1일)
              </span>
            </label>
            <label className="block text-sm">
              <span className="text-zinc-700">Interest basis</span>
              <select
                value={form.interest_basis}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    interest_basis: e.target.value as LedgerPayoffInterestBasis,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400"
              >
                <option value="actual_365">Actual / 365 (은행 분할상환표)</option>
                <option value="monthly_12">Monthly ÷ 12</option>
              </select>
            </label>
          </div>

          {form.amortization_type === "custom" ? (
            <label className="block text-sm">
              <span className="text-zinc-700">Custom monthly payment (KRW)</span>
              <input
                inputMode="numeric"
                value={form.custom_monthly_payment}
                onChange={(e) =>
                  setForm((f) => ({ ...f, custom_monthly_payment: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-zinc-400"
              />
            </label>
          ) : null}

          <div className="rounded-xl border border-zinc-100 bg-zinc-50/60 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              Prepayment fee (optional)
            </p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <label className="block text-sm">
                <span className="text-zinc-700">Fee rate (%)</span>
                <input
                  inputMode="decimal"
                  value={form.prepayment_fee_rate}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, prepayment_fee_rate: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                />
              </label>
              <label className="block text-sm">
                <span className="text-zinc-700">Fee-free after</span>
                <input
                  type="date"
                  value={form.fee_free_after_date}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, fee_free_after_date: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-zinc-600 hover:bg-zinc-100">
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              {busy ? "Saving…" : "Save loan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}