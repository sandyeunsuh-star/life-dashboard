"use client";

import { Plus, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";

import type { LedgerPayoffMilestone } from "@/lib/supabase/types/ledger-payoff";

type MilestoneDraft = {
  id?: string;
  title: string;
  targetMode: "balance" | "percent";
  target_remaining_balance: string;
  target_percent_paid: string;
  bonus_points: string;
};

type Props = {
  open: boolean;
  milestones: LedgerPayoffMilestone[];
  onClose: () => void;
  onSave: (drafts: MilestoneDraft[]) => Promise<boolean>;
};

function toDrafts(milestones: LedgerPayoffMilestone[]): MilestoneDraft[] {
  if (!milestones.length) {
    return [
      {
        title: "Halfway there",
        targetMode: "percent",
        target_remaining_balance: "",
        target_percent_paid: "50",
        bonus_points: "100",
      },
    ];
  }
  return milestones.map((m) => ({
    id: m.id,
    title: m.title,
    targetMode:
      m.target_percent_paid != null ? ("percent" as const) : ("balance" as const),
    target_remaining_balance:
      m.target_remaining_balance != null
        ? String(m.target_remaining_balance)
        : "",
    target_percent_paid:
      m.target_percent_paid != null ? String(m.target_percent_paid) : "",
    bonus_points: String(m.bonus_points),
  }));
}

export function PayoffMilestonesModal({
  open,
  milestones,
  onClose,
  onSave,
}: Props) {
  const [drafts, setDrafts] = useState(() => toDrafts(milestones));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setDrafts(toDrafts(milestones));
  }, [open, milestones]);

  if (!open) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const ok = await onSave(drafts);
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-zinc-900/40 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
          <h2 className="font-serif text-lg text-zinc-900">Milestone flags</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-4 p-5">
          {drafts.map((draft, index) => (
            <div key={draft.id ?? `new-${index}`} className="rounded-xl border border-zinc-200 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <input
                  value={draft.title}
                  onChange={(e) =>
                    setDrafts((list) =>
                      list.map((row, i) =>
                        i === index ? { ...row, title: e.target.value } : row,
                      ),
                    )
                  }
                  className="min-w-0 flex-1 rounded-lg border border-zinc-200 px-2 py-1.5 text-sm outline-none focus:border-zinc-400"
                  placeholder="Title"
                />
                <button
                  type="button"
                  onClick={() =>
                    setDrafts((list) => list.filter((_, i) => i !== index))
                  }
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-700"
                  aria-label="Remove milestone"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              <select
                value={draft.targetMode}
                onChange={(e) =>
                  setDrafts((list) =>
                    list.map((row, i) =>
                      i === index
                        ? {
                            ...row,
                            targetMode: e.target.value as "balance" | "percent",
                          }
                        : row,
                    ),
                  )
                }
                className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-sm"
              >
                <option value="percent">Target % paid</option>
                <option value="balance">Target remaining balance</option>
              </select>
              {draft.targetMode === "percent" ? (
                <input
                  inputMode="decimal"
                  value={draft.target_percent_paid}
                  onChange={(e) =>
                    setDrafts((list) =>
                      list.map((row, i) =>
                        i === index
                          ? { ...row, target_percent_paid: e.target.value }
                          : row,
                      ),
                    )
                  }
                  className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-sm"
                  placeholder="% paid (e.g. 50)"
                />
              ) : (
                <input
                  inputMode="numeric"
                  value={draft.target_remaining_balance}
                  onChange={(e) =>
                    setDrafts((list) =>
                      list.map((row, i) =>
                        i === index
                          ? { ...row, target_remaining_balance: e.target.value }
                          : row,
                      ),
                    )
                  }
                  className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-sm"
                  placeholder="Remaining balance (KRW)"
                />
              )}
              <input
                inputMode="numeric"
                value={draft.bonus_points}
                onChange={(e) =>
                  setDrafts((list) =>
                    list.map((row, i) =>
                      i === index ? { ...row, bonus_points: e.target.value } : row,
                    ),
                  )
                }
                className="w-full rounded-lg border border-zinc-200 px-2 py-1.5 text-sm"
                placeholder="Tidy Guild bonus points"
              />
            </div>
          ))}

          <button
            type="button"
            onClick={() =>
              setDrafts((list) => [
                ...list,
                {
                  title: "",
                  targetMode: "percent",
                  target_remaining_balance: "",
                  target_percent_paid: "75",
                  bonus_points: "50",
                },
              ])
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-zinc-300 px-3 py-2 text-sm text-zinc-600 hover:border-zinc-400 hover:bg-zinc-50"
          >
            <Plus className="size-4" />
            Add milestone
          </button>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-zinc-600 hover:bg-zinc-100">
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              {busy ? "Saving…" : "Save milestones"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export type { MilestoneDraft };