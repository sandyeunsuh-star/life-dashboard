"use client";

import { useState } from "react";

import { formatKrw } from "@/components/ledger/format-krw";
import type { AmortizationScheduleRow } from "@/lib/ledger/amortization";

type Props = {
  rows: AmortizationScheduleRow[];
  maskAmounts: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onEditRow: (row: AmortizationScheduleRow) => void;
};

export function PayoffScheduleTable({
  rows,
  maskAmounts,
  collapsed,
  onToggleCollapsed,
  onEditRow,
}: Props) {
  const [showAll, setShowAll] = useState(false);
  const visible =
    collapsed && !showAll
      ? rows.slice(0, 6)
      : rows.slice(0, showAll ? rows.length : 24);

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-serif text-lg text-zinc-900">Amortization schedule</h3>
          <p className="text-xs text-zinc-500">
            Tap a row to override interest or principal for that month.
          </p>
        </div>
        {collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapsed}
            className="text-xs font-medium text-emerald-800 hover:underline"
          >
            Show schedule
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapsed}
            className="text-xs font-medium text-zinc-600 hover:underline"
          >
            Collapse
          </button>
        )}
      </div>

      {collapsed ? null : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-100 text-zinc-500">
                <th className="py-2 pr-2 font-medium">Due date</th>
                <th className="py-2 pr-2 font-medium">Payment</th>
                <th className="py-2 pr-2 font-medium">Principal</th>
                <th className="py-2 pr-2 font-medium">Interest</th>
                <th className="py-2 pr-2 font-medium">Extra</th>
                <th className="py-2 font-medium">Balance</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr
                  key={row.periodMonth}
                  className={`border-b border-zinc-50 ${
                    row.overrideNote ? "bg-amber-50/50" : row.isActual ? "" : "text-zinc-500"
                  }`}
                >
                  <td className="py-2 pr-2 tabular-nums">
                    <button
                      type="button"
                      onClick={() => onEditRow(row)}
                      className="rounded px-1 hover:bg-zinc-100"
                    >
                      {row.paymentDueDate}
                    </button>
                  </td>
                  <td className="py-2 pr-2 tabular-nums">
                    {formatKrw(row.payment, maskAmounts)}
                  </td>
                  <td className="py-2 pr-2 tabular-nums">
                    {formatKrw(row.principal, maskAmounts)}
                  </td>
                  <td className="py-2 pr-2 tabular-nums">
                    {formatKrw(row.interest, maskAmounts)}
                  </td>
                  <td className="py-2 pr-2 tabular-nums">
                    {row.extraPrincipal > 0
                      ? formatKrw(row.extraPrincipal, maskAmounts)
                      : "—"}
                  </td>
                  <td className="py-2 tabular-nums">
                    {formatKrw(row.endingBalance, maskAmounts)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > visible.length || (!showAll && rows.length > 24) ? (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="mt-3 text-xs font-medium text-zinc-600 hover:underline"
            >
              Show all {rows.length} months
            </button>
          ) : null}
        </div>
      )}
    </section>
  );
}