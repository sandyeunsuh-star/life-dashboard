"use client";

import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";

import {
  LedgerViewSwitcher,
  type LedgerView,
} from "@/components/ledger/ledger-view-switcher";
import { PayoffWorkspace } from "@/components/ledger/payoff-workspace";
import { MoneyJarTabs } from "@/components/money-jar-tabs";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import {
  createLedgerGroup,
  createLedgerItem,
  createLedgerWin,
  deleteLedgerEntry,
  deleteLedgerGroup,
  deleteLedgerItem,
  fetchLedgerSnapshot,
  initializeLedgerStarterTemplate,
  saveLedgerAnchor,
  updateLedgerGroup,
  updateLedgerItem,
  upsertLedgerEntry,
} from "@/lib/supabase/queries/ledger";
import type {
  LedgerAnchor,
  LedgerEntry,
  LedgerGroup,
  LedgerItem,
  LedgerSnapshot,
  LedgerWin,
} from "@/lib/supabase/types/ledger";
import type { LedgerPayoffSnapshot } from "@/lib/supabase/types/ledger-payoff";
import { revalidateAfterTidyPoints } from "@/lib/tidy/revalidate-after-points";

const DEFAULT_REMINDER =
  "YNAB is reconciled. Bills are covered. Month-to-month shifts are normal data, not danger.";
const DEFAULT_STATUS = "Essentials Covered · Steady Ground";
const WIN_QUICK_PICKS = [
  "Updated YNAB totals calmly",
  "Adjusted next month's plan",
  "Reviewed without judgment",
];
const MONTH_NAMES = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEPT",
  "OCT",
  "NOV",
  "DEC",
];

type Props = {
  initial: LedgerSnapshot;
  initialPayoff: LedgerPayoffSnapshot;
  initialMonth: string;
};

function monthDate(key: string) {
  return `${key}-01`;
}

function monthKey(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthWindow(endMonth: string) {
  const [year, month] = endMonth.split("-").map(Number);
  return Array.from({ length: 4 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - (3 - index), 1));
    return monthKey(date);
  });
}

function moveMonth(key: string, delta: number) {
  const [year, month] = key.split("-").map(Number);
  return monthKey(new Date(Date.UTC(year, month - 1 + delta, 1)));
}

function monthLabel(key: string) {
  const [year, month] = key.split("-").map(Number);
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

function formatWon(amount: number) {
  const rounded = Math.round(amount);
  return rounded < 0
    ? `-₩${Math.abs(rounded).toLocaleString("en-US")}`
    : `₩${rounded.toLocaleString("en-US")}`;
}

function monthlyValue(
  entries: LedgerEntry[],
  itemIds: Set<string>,
  month: string,
) {
  const matching = entries.filter(
    (entry) => itemIds.has(entry.item_id) && entry.month_date === monthDate(month),
  );
  return {
    value: matching.reduce((sum, entry) => sum + entry.amount, 0),
    hasData: matching.length > 0,
  };
}

function average(values: number[]) {
  return values.length
    ? values.reduce((total, value) => total + value, 0) / values.length
    : null;
}

function ErrorMessage({ children }: { children: string }) {
  return (
    <p
      role="alert"
      className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
    >
      {children}
    </p>
  );
}

function LedgerNameControl({
  name,
  onSave,
  onDelete,
  compact = false,
}: {
  name: string;
  onSave: (name: string) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
  compact?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [busy, setBusy] = useState(false);

  async function save() {
    const nextName = draft.trim();
    if (!nextName || nextName === name) {
      setDraft(name);
      setEditing(false);
      return;
    }
    setBusy(true);
    if (await onSave(nextName)) setEditing(false);
    setBusy(false);
  }

  async function remove() {
    setBusy(true);
    await onDelete();
    setBusy(false);
  }

  if (editing) {
    return (
      <form
        className="flex items-center gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <input
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="min-w-0 rounded-lg border border-zinc-300 bg-white px-2 py-1 text-sm text-zinc-900 outline-none focus:border-zinc-500"
          aria-label={`Rename ${name}`}
        />
        <button
          type="submit"
          disabled={busy || !draft.trim()}
          className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-40"
          aria-label="Save name"
        >
          <Check className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => {
            setDraft(name);
            setEditing(false);
          }}
          className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          aria-label="Cancel rename"
        >
          <X className="size-4" aria-hidden />
        </button>
      </form>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <span className={compact ? "truncate text-sm text-zinc-800" : "truncate font-medium text-zinc-900"}>
        {name}
      </span>
      <button
        type="button"
        onClick={() => {
          setDraft(name);
          setEditing(true);
        }}
        className="rounded-md p-1 text-zinc-400 opacity-70 transition hover:bg-white hover:text-zinc-800 sm:opacity-0 sm:group-hover:opacity-100"
        aria-label={`Rename ${name}`}
      >
        <Pencil className="size-3.5" aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => void remove()}
        disabled={busy}
        className="rounded-md p-1 text-zinc-400 opacity-70 transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 sm:opacity-0 sm:group-hover:opacity-100"
        aria-label={`Delete ${name}`}
      >
        <Trash2 className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

function LedgerEntryCell({
  entry,
  month,
  itemId,
  softNumbers,
  onSave,
}: {
  entry: LedgerEntry | undefined;
  month: string;
  itemId: string;
  softNumbers: boolean;
  onSave: (
    itemId: string,
    month: string,
    amount: string,
    note: string,
  ) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(
    entry ? String(entry.amount) : "",
  );
  const [note, setNote] = useState(entry?.context_note ?? "");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const saved = await onSave(itemId, month, amount, note);
    if (saved) setEditing(false);
    setBusy(false);
  }

  if (!editing) {
    const display = entry
      ? softNumbers
        ? "₩•••,•••"
        : formatWon(entry.amount)
      : "—";
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        title={entry?.context_note || "Edit monthly total"}
        className="group/cell flex min-h-9 w-full items-center justify-center gap-1 rounded-lg px-1 text-xs tabular-nums text-zinc-700 transition hover:bg-zinc-100"
      >
        <span>{display}</span>
        {entry?.context_note ? (
          <span
            aria-label={`Context: ${entry.context_note}`}
            title={entry.context_note}
            className="size-1.5 shrink-0 rounded-full bg-amber-500"
          />
        ) : null}
      </button>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      className="min-w-40 space-y-1.5 rounded-lg border border-zinc-200 bg-white p-2 shadow-sm"
    >
      <label className="sr-only" htmlFor={`amount-${itemId}-${month}`}>
        Monthly amount
      </label>
      <input
        autoFocus
        id={`amount-${itemId}-${month}`}
        type="text"
        inputMode="decimal"
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        onBlur={() => setAmount((current) => current.replaceAll(",", "").trim())}
        onPaste={(event) => {
          const pasted = event.clipboardData
            .getData("text")
            .replaceAll(",", "")
            .trim();
          if (pasted !== event.clipboardData.getData("text")) {
            event.preventDefault();
            setAmount(pasted);
          }
        }}
        className="w-full rounded-md border border-zinc-200 px-2 py-1.5 text-xs tabular-nums outline-none focus:border-zinc-500"
        placeholder="₩ amount"
      />
      <input
        value={note}
        onChange={(event) => setNote(event.target.value)}
        className="w-full rounded-md border border-zinc-200 px-2 py-1.5 text-xs outline-none focus:border-zinc-500"
        placeholder="Context note (optional)"
      />
      <div className="flex justify-end gap-1">
        {entry ? (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              if (await onSave(itemId, month, "", "")) setEditing(false);
              setBusy(false);
            }}
            className="mr-auto px-2 py-1 text-xs text-zinc-500 hover:text-rose-700 disabled:opacity-40"
          >
            Clear
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="rounded-md px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          Save
        </button>
      </div>
    </form>
  );
}

function AddNameForm({
  placeholder,
  onAdd,
  onCancel,
}: {
  placeholder: string;
  onAdd: (name: string) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (!name.trim()) return;
        setBusy(true);
        if (await onAdd(name.trim())) onCancel();
        setBusy(false);
      }}
      className="flex items-center gap-2"
    >
      <input
        autoFocus
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-400"
      />
      <button
        type="submit"
        disabled={!name.trim() || busy}
        className="rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
      >
        Add
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="rounded-lg px-2 py-2 text-sm text-zinc-500 hover:bg-zinc-100"
      >
        Cancel
      </button>
    </form>
  );
}

export function LedgerDashboard({ initial, initialPayoff, initialMonth }: Props) {
  const supabase = useMemo(() => createBrowserClientInstance(), []);
  const [groups, setGroups] = useState(initial.groups);
  const [items, setItems] = useState(initial.items);
  const [entries, setEntries] = useState(initial.entries);
  const [wins, setWins] = useState(initial.wins);
  const [anchor, setAnchor] = useState<LedgerAnchor | null>(initial.anchor);
  const [selectedMonth, setSelectedMonth] = useState(initialMonth);
  const [errorMessage, setErrorMessage] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [editingAnchor, setEditingAnchor] = useState(false);
  const [reminderDraft, setReminderDraft] = useState(
    initial.anchor?.reminder ?? DEFAULT_REMINDER,
  );
  const [statusDraft, setStatusDraft] = useState(
    initial.anchor?.status_label ?? DEFAULT_STATUS,
  );
  const [winDraft, setWinDraft] = useState("");
  const [groupFormOpen, setGroupFormOpen] = useState(false);
  const [itemFormGroupId, setItemFormGroupId] = useState<string | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(
    new Set(),
  );
  const months = useMemo(() => monthWindow(selectedMonth), [selectedMonth]);
  const softNumbers = anchor?.soft_numbers_mode ?? false;
  const [ledgerView, setLedgerView] = useState<LedgerView>("monthly");

  function report(error: unknown) {
    setErrorMessage(
      error && typeof error === "object" && "message" in error
        ? formatSupabaseError(error as { message: string })
        : "Something went wrong. Please try again.",
    );
  }

  async function refreshSnapshot() {
    const result = await fetchLedgerSnapshot(supabase);
    if (result.error || !result.data) {
      report(result.error);
      return false;
    }
    setGroups(result.data.groups);
    setItems(result.data.items);
    setEntries(result.data.entries);
    setWins(result.data.wins);
    setAnchor(result.data.anchor);
    return true;
  }

  async function saveAnchor(values: {
    reminder: string;
    status_label: string;
    soft_numbers_mode: boolean;
  }) {
    setErrorMessage("");
    const result = await saveLedgerAnchor(supabase, values);
    if (result.error || !result.data) {
      report(result.error);
      return false;
    }
    setAnchor(result.data);
    return true;
  }

  async function toggleSoftNumbers() {
    const next = !softNumbers;
    await saveAnchor({
      reminder: anchor?.reminder ?? DEFAULT_REMINDER,
      status_label: anchor?.status_label ?? DEFAULT_STATUS,
      soft_numbers_mode: next,
    });
  }

  async function addWin(text: string) {
    setErrorMessage("");
    setBusyAction("win");
    const result = await createLedgerWin(supabase, text);
    if (result.error || !result.data) {
      report(result.error);
      setBusyAction("");
      return false;
    }
    setWins((current) => [result.data as LedgerWin, ...current].slice(0, 8));
    setBusyAction("");
    setWinDraft("");
    await revalidateAfterTidyPoints();
    return true;
  }

  async function addGroup(name: string) {
    setErrorMessage("");
    const result = await createLedgerGroup(supabase, name);
    if (result.error || !result.data) {
      report(result.error);
      return false;
    }
    setGroups((current) => [...current, result.data as LedgerGroup]);
    return true;
  }

  async function changeGroupName(groupId: string, name: string) {
    setErrorMessage("");
    const result = await updateLedgerGroup(supabase, groupId, name);
    if (result.error || !result.data) {
      report(result.error);
      return false;
    }
    setGroups((current) =>
      current.map((group) =>
        group.id === groupId ? (result.data as LedgerGroup) : group,
      ),
    );
    return true;
  }

  async function removeGroup(groupId: string) {
    setErrorMessage("");
    const result = await deleteLedgerGroup(supabase, groupId);
    if (result.error) {
      report(result.error);
      return false;
    }
    setGroups((current) => current.filter((group) => group.id !== groupId));
    const removedItemIds = new Set(
      items.filter((item) => item.group_id === groupId).map((item) => item.id),
    );
    setItems((current) => current.filter((item) => !removedItemIds.has(item.id)));
    setEntries((current) =>
      current.filter((entry) => !removedItemIds.has(entry.item_id)),
    );
    return true;
  }

  async function addItem(groupId: string, name: string) {
    setErrorMessage("");
    const result = await createLedgerItem(supabase, groupId, name);
    if (result.error || !result.data) {
      report(result.error);
      return false;
    }
    setItems((current) => [...current, result.data as LedgerItem]);
    return true;
  }

  async function changeItemName(itemId: string, name: string) {
    setErrorMessage("");
    const result = await updateLedgerItem(supabase, itemId, name);
    if (result.error || !result.data) {
      report(result.error);
      return false;
    }
    setItems((current) =>
      current.map((item) =>
        item.id === itemId ? (result.data as LedgerItem) : item,
      ),
    );
    return true;
  }

  async function removeItem(itemId: string) {
    setErrorMessage("");
    const result = await deleteLedgerItem(supabase, itemId);
    if (result.error) {
      report(result.error);
      return false;
    }
    setItems((current) => current.filter((item) => item.id !== itemId));
    setEntries((current) => current.filter((entry) => entry.item_id !== itemId));
    return true;
  }

  async function saveEntry(
    itemId: string,
    month: string,
    amountText: string,
    noteText: string,
  ) {
    setErrorMessage("");
    const cleanAmount = amountText.replaceAll(",", "").trim();
    const contextNote = noteText.trim();
    if (!cleanAmount && !contextNote) {
      const result = await deleteLedgerEntry(
        supabase,
        itemId,
        monthDate(month),
      );
      if (result.error) {
        report(result.error);
        return false;
      }
      setEntries((current) =>
        current.filter(
          (entry) =>
            entry.item_id !== itemId || entry.month_date !== monthDate(month),
        ),
      );
      return true;
    }
    const amount = cleanAmount ? Number(cleanAmount) : 0;
    if (!Number.isFinite(amount)) {
      setErrorMessage("Enter a valid KRW amount.");
      return false;
    }
    const result = await upsertLedgerEntry(supabase, {
      item_id: itemId,
      month_date: monthDate(month),
      amount: Math.round(amount),
      context_note: contextNote || null,
    });
    if (result.error || !result.data) {
      report(result.error);
      return false;
    }
    setEntries((current) => [
      ...current.filter(
        (entry) =>
          entry.item_id !== itemId || entry.month_date !== monthDate(month),
      ),
      result.data as LedgerEntry,
    ]);
    return true;
  }

  async function loadStarter() {
    setErrorMessage("");
    setBusyAction("starter");
    const result = await initializeLedgerStarterTemplate(supabase);
    if (result.error) {
      report(result.error);
      setBusyAction("");
      return;
    }
    await refreshSnapshot();
    setBusyAction("");
  }

  const groupedItems = useMemo(
    () =>
      new Map(
        groups.map((group) => [
          group.id,
          items.filter((item) => item.group_id === group.id),
        ]),
      ),
    [groups, items],
  );

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 pb-28 sm:px-6 sm:py-10">
      <MoneyJarTabs active="ledger" />
      <header className="mb-7">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-zinc-500">
          Money Jar
        </p>
        <h1 className="mt-1 font-serif text-3xl tracking-tight text-zinc-900">
          The Ledger
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600">
          A calm monthly view of your YNAB categories. Trends are information,
          not a measure of how you are doing.
        </p>
        <div className="mt-5">
          <LedgerViewSwitcher value={ledgerView} onChange={setLedgerView} />
        </div>
      </header>

      {ledgerView === "payoff" ? (
        <PayoffWorkspace initial={initialPayoff} ledgerItems={items} />
      ) : null}

      {ledgerView === "monthly" ? (
      <div className="space-y-5">
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
                  {anchor?.status_label ?? DEFAULT_STATUS}
                </span>
                <button
                  type="button"
                  onClick={() => void toggleSoftNumbers()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 px-2.5 py-1 text-[11px] text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900"
                >
                  {softNumbers ? (
                    <Eye className="size-3.5" aria-hidden />
                  ) : (
                    <EyeOff className="size-3.5" aria-hidden />
                  )}
                  {softNumbers ? "Show exact ₩" : "Hide exact ₩"}
                </button>
              </div>
              {editingAnchor ? (
                <form
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (
                      await saveAnchor({
                        reminder: reminderDraft.trim(),
                        status_label: statusDraft.trim() || DEFAULT_STATUS,
                        soft_numbers_mode: softNumbers,
                      })
                    ) {
                      setEditingAnchor(false);
                    }
                  }}
                  className="space-y-2"
                >
                  <textarea
                    value={reminderDraft}
                    onChange={(event) => setReminderDraft(event.target.value)}
                    rows={2}
                    className="w-full resize-y rounded-xl border border-zinc-200 px-3 py-2 text-sm leading-relaxed text-zinc-800 outline-none focus:border-zinc-400"
                    aria-label="Grounding reminder"
                  />
                  <input
                    value={statusDraft}
                    onChange={(event) => setStatusDraft(event.target.value)}
                    className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs outline-none focus:border-zinc-400"
                    aria-label="Grounding status"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-700"
                    >
                      <Save className="size-3.5" aria-hidden />
                      Save anchor
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReminderDraft(anchor?.reminder ?? DEFAULT_REMINDER);
                        setStatusDraft(anchor?.status_label ?? DEFAULT_STATUS);
                        setEditingAnchor(false);
                      }}
                      className="rounded-lg px-3 py-2 text-xs text-zinc-500 hover:bg-zinc-100"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex items-start gap-2">
                  <p className="font-serif text-lg leading-relaxed text-zinc-800">
                    {anchor?.reminder ?? DEFAULT_REMINDER}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setReminderDraft(anchor?.reminder ?? DEFAULT_REMINDER);
                      setStatusDraft(anchor?.status_label ?? DEFAULT_STATUS);
                      setEditingAnchor(true);
                    }}
                    className="mt-1 rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
                    aria-label="Edit grounding anchor"
                  >
                    <Pencil className="size-3.5" aria-hidden />
                  </button>
                </div>
              )}
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-50 px-3 py-1.5 text-xs text-zinc-600">
              <Sparkles className="size-3.5 text-amber-600" aria-hidden />
              Safety &amp; enough
            </span>
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl text-zinc-900">
                Brave Money Wins
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                Showing up earns +15 Tidy Guild pts. No judgment, just noticing.
              </p>
            </div>
            <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] text-zinc-500">
              Monthly check-in
            </span>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void addWin(winDraft);
            }}
            className="mt-4 flex flex-col gap-2 sm:flex-row"
          >
            <input
              value={winDraft}
              onChange={(event) => setWinDraft(event.target.value)}
              placeholder="Name a money win or gentle check-in..."
              className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-3 py-2.5 text-sm outline-none placeholder:text-zinc-400 focus:border-zinc-400"
            />
            <button
              type="submit"
              disabled={!winDraft.trim() || busyAction === "win"}
              className="rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:opacity-40"
            >
              {busyAction === "win" ? "Saving…" : "Log +15 pts"}
            </button>
          </form>
          <div className="mt-3 flex flex-wrap gap-2">
            {WIN_QUICK_PICKS.map((win) => (
              <button
                key={win}
                type="button"
                disabled={busyAction === "win"}
                onClick={() => void addWin(win)}
                className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-600 transition hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-50"
              >
                {win}
              </button>
            ))}
          </div>
          {wins.length ? (
            <ul className="mt-4 grid gap-2 border-t border-zinc-100 pt-3 sm:grid-cols-2 lg:grid-cols-3">
              {wins.slice(0, 3).map((win) => (
                <li
                  key={win.id}
                  className="flex min-w-0 items-center justify-between gap-2 text-xs text-zinc-600"
                >
                  <span className="truncate">{win.win_text}</span>
                  <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                    +15
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        {errorMessage ? <ErrorMessage>{errorMessage}</ErrorMessage> : null}

        <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-5 py-4 sm:px-6">
            <div>
              <h2 className="font-serif text-xl text-zinc-900">
                Monthly YNAB Roll-Up
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                Four months at a time · amounts in KRW
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedMonth((month) => moveMonth(month, -1))}
                className="inline-flex items-center gap-1 rounded-full border border-zinc-200 px-3 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50"
              >
                <ChevronLeft className="size-3.5" aria-hidden />
                Prev
              </button>
              <span className="min-w-28 text-center text-xs font-medium text-zinc-700">
                {monthLabel(months[0])} — {monthLabel(months[3])}
              </span>
              <button
                type="button"
                onClick={() => setSelectedMonth((month) => moveMonth(month, 1))}
                className="inline-flex items-center gap-1 rounded-full border border-zinc-200 px-3 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50"
              >
                Next
                <ChevronRight className="size-3.5" aria-hidden />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
            <p className="text-xs leading-relaxed text-zinc-500">
              This is a place to notice patterns gently—not to grade a month.
            </p>
            {groupFormOpen ? (
              <AddNameForm
                placeholder="Category group name"
                onAdd={addGroup}
                onCancel={() => setGroupFormOpen(false)}
              />
            ) : (
              <button
                type="button"
                onClick={() => setGroupFormOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
              >
                <Plus className="size-3.5" aria-hidden />
                Add Category Group
              </button>
            )}
          </div>

          {groups.length === 0 ? (
            <div className="mx-5 mb-5 rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/70 p-6 text-center sm:mx-6">
              <h3 className="font-serif text-lg text-zinc-900">
                Start with a gentle framework
              </h3>
              <p className="mx-auto mt-1 max-w-lg text-sm leading-relaxed text-zinc-600">
                Add a starter set of Bills, Debt, Credit Card Payments, Needs,
                and Wants / Joy categories. You can rename, remove, or add
                anything afterward.
              </p>
              <button
                type="button"
                disabled={busyAction === "starter"}
                onClick={() => void loadStarter()}
                className="mt-4 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:opacity-50"
              >
                {busyAction === "starter"
                  ? "Loading categories…"
                  : "Load Starter Categories"}
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto border-t border-zinc-100">
              <table className="w-full min-w-[790px] border-collapse text-left">
                <thead>
                  <tr className="bg-zinc-50/80 text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-500">
                    <th scope="col" className="w-[30%] px-5 py-3 sm:px-6">
                      Category
                    </th>
                    {months.map((month) => (
                      <th
                        key={month}
                        scope="col"
                        className="px-2 py-3 text-center"
                      >
                        {monthLabel(month)}
                      </th>
                    ))}
                    <th scope="col" className="px-3 py-3 text-center">
                      Average
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((group) => {
                    const groupItems = groupedItems.get(group.id) ?? [];
                    const itemIds = new Set(groupItems.map((item) => item.id));
                    const collapsed = collapsedGroups.has(group.id);
                    const subtotal = months.map((month) =>
                      monthlyValue(entries, itemIds, month),
                    );
                    const subtotalAverage = average(
                      subtotal
                        .filter((value) => value.hasData)
                        .map((value) => value.value),
                    );
                    const previous = subtotal[2];
                    const current = subtotal[3];
                    const shift =
                      previous.hasData || current.hasData
                        ? current.value - previous.value
                        : 0;

                    return (
                      <FragmentGroup
                        key={group.id}
                        group={group}
                        groupItems={groupItems}
                        collapsed={collapsed}
                        months={months}
                        entries={entries}
                        subtotal={subtotal}
                        subtotalAverage={subtotalAverage}
                        shift={shift}
                        hasShiftData={previous.hasData || current.hasData}
                        softNumbers={softNumbers}
                        itemFormGroupId={itemFormGroupId}
                        setItemFormGroupId={setItemFormGroupId}
                        onToggleCollapse={() =>
                          setCollapsedGroups((currentSet) => {
                            const nextSet = new Set(currentSet);
                            if (nextSet.has(group.id)) nextSet.delete(group.id);
                            else nextSet.add(group.id);
                            return nextSet;
                          })
                        }
                        onSaveGroup={(name) => changeGroupName(group.id, name)}
                        onDeleteGroup={() => removeGroup(group.id)}
                        onAddItem={(name) => addItem(group.id, name)}
                        onSaveItem={changeItemName}
                        onDeleteItem={removeItem}
                        onSaveEntry={saveEntry}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      ) : null}
    </main>
  );
}

function FragmentGroup({
  group,
  groupItems,
  collapsed,
  months,
  entries,
  subtotal,
  subtotalAverage,
  shift,
  hasShiftData,
  softNumbers,
  itemFormGroupId,
  setItemFormGroupId,
  onToggleCollapse,
  onSaveGroup,
  onDeleteGroup,
  onAddItem,
  onSaveItem,
  onDeleteItem,
  onSaveEntry,
}: {
  group: LedgerGroup;
  groupItems: LedgerItem[];
  collapsed: boolean;
  months: string[];
  entries: LedgerEntry[];
  subtotal: Array<{ value: number; hasData: boolean }>;
  subtotalAverage: number | null;
  shift: number;
  hasShiftData: boolean;
  softNumbers: boolean;
  itemFormGroupId: string | null;
  setItemFormGroupId: (groupId: string | null) => void;
  onToggleCollapse: () => void;
  onSaveGroup: (name: string) => Promise<boolean>;
  onDeleteGroup: () => Promise<boolean>;
  onAddItem: (name: string) => Promise<boolean>;
  onSaveItem: (itemId: string, name: string) => Promise<boolean>;
  onDeleteItem: (itemId: string) => Promise<boolean>;
  onSaveEntry: (
    itemId: string,
    month: string,
    amount: string,
    note: string,
  ) => Promise<boolean>;
}) {
  return (
    <>
      <tr className="group border-t border-zinc-200 bg-zinc-50/80">
        <th scope="rowgroup" className="px-5 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="rounded-md p-1 text-zinc-500 hover:bg-white hover:text-zinc-900"
              aria-label={collapsed ? `Expand ${group.name}` : `Collapse ${group.name}`}
            >
              {collapsed ? (
                <ChevronDown className="size-4" aria-hidden />
              ) : (
                <ChevronUp className="size-4" aria-hidden />
              )}
            </button>
            <LedgerNameControl
              name={group.name}
              onSave={onSaveGroup}
              onDelete={onDeleteGroup}
            />
          </div>
        </th>
        {months.map((month) => (
          <td key={month} className="px-2 py-3 text-center text-xs text-zinc-400">
            {collapsed ? "—" : ""}
          </td>
        ))}
        <td className="px-3 py-3 text-center text-xs text-zinc-400">
          {collapsed ? "—" : ""}
        </td>
      </tr>
      {!collapsed ? (
        <>
          {groupItems.map((item) => {
            const values = months.map((month) =>
              monthlyValue(entries, new Set([item.id]), month),
            );
            const itemAverage = average(
              values
                .filter((value) => value.hasData)
                .map((value) => value.value),
            );
            return (
              <tr
                key={item.id}
                className="group border-b border-zinc-100 transition hover:bg-zinc-50/50"
              >
                <th scope="row" className="px-5 py-2 pl-12 sm:px-6 sm:pl-14">
                  <LedgerNameControl
                    name={item.name}
                    compact
                    onSave={(name) => onSaveItem(item.id, name)}
                    onDelete={() => onDeleteItem(item.id)}
                  />
                </th>
                {months.map((month) => (
                  <td key={month} className="min-w-28 px-1 py-1 text-center">
                    <LedgerEntryCell
                      entry={entries.find(
                        (entry) =>
                          entry.item_id === item.id &&
                          entry.month_date === monthDate(month),
                      )}
                      itemId={item.id}
                      month={month}
                      softNumbers={softNumbers}
                      onSave={onSaveEntry}
                    />
                  </td>
                ))}
                <td className="px-2 py-2 text-center text-xs tabular-nums text-zinc-600">
                  {itemAverage === null
                    ? "—"
                    : softNumbers
                      ? "₩•••,•••"
                      : formatWon(itemAverage)}
                </td>
              </tr>
            );
          })}
          <tr className="border-b border-zinc-100">
            <td colSpan={6} className="px-5 py-2 pl-12 sm:px-6 sm:pl-14">
              {itemFormGroupId === group.id ? (
                <AddNameForm
                  placeholder="Line item name"
                  onAdd={onAddItem}
                  onCancel={() => setItemFormGroupId(null)}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setItemFormGroupId(group.id)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800"
                >
                  <Plus className="size-3.5" aria-hidden />
                  Add Item
                </button>
              )}
            </td>
          </tr>
          <tr className="bg-zinc-50/70 text-xs font-medium tabular-nums text-zinc-700">
            <th scope="row" className="px-5 py-2.5 pl-12 sm:px-6 sm:pl-14">
              Sub-total
            </th>
            {subtotal.map((value, index) => (
              <td key={months[index]} className="px-2 py-2.5 text-center">
                {!value.hasData
                  ? "—"
                  : softNumbers
                    ? "₩•••,•••"
                    : formatWon(value.value)}
              </td>
            ))}
            <td className="px-2 py-2.5 text-center">
              {subtotalAverage === null
                ? "—"
                : softNumbers
                  ? "₩•••,•••"
                  : formatWon(subtotalAverage)}
            </td>
          </tr>
          <tr className="border-b border-zinc-200 text-[11px]">
            <th scope="row" className="px-5 py-2 pl-12 text-left font-normal text-zinc-500 sm:px-6 sm:pl-14">
              Shift vs. prev month
            </th>
            <td colSpan={3} />
            <td className="px-2 py-2 text-center">
              {!hasShiftData || shift === 0 ? (
                <span className="rounded-full bg-zinc-100 px-2 py-1 text-zinc-500">
                  ≈ steady
                </span>
              ) : softNumbers ? (
                <span className="rounded-full bg-zinc-100 px-2 py-1 text-zinc-500">
                  Change hidden
                </span>
              ) : shift < 0 ? (
                <span className="whitespace-nowrap rounded-full bg-emerald-50/70 px-2 py-1 text-emerald-700">
                  ↓ {formatWon(Math.abs(shift))} eased
                </span>
              ) : (
                <span className="whitespace-nowrap rounded-full bg-stone-100 px-2 py-1 text-stone-700">
                  ↑ {formatWon(shift)} higher
                </span>
              )}
            </td>
            <td />
          </tr>
        </>
      ) : null}
    </>
  );
}
