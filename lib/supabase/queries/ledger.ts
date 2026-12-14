import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "@/lib/supabase/errors";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import { insertTidyPointLog } from "@/lib/supabase/tidy-point-log";
import {
  calculatePrepaymentFee,
  defaultFeeFreeAfterDate,
  defaultPaymentDayOfMonth,
} from "@/lib/ledger/amortization";
import type {
  LedgerAnchor,
  LedgerEntry,
  LedgerGroup,
  LedgerItem,
  LedgerSnapshot,
  LedgerWin,
} from "@/lib/supabase/types/ledger";
import {
  DEFAULT_LEDGER_PAYOFF_CALM_PREFS,
  type LedgerPayoffCalmPrefs,
  type LedgerPayoffLoan,
  type LedgerPayoffMilestone,
  type LedgerPayoffPayment,
  type LedgerPayoffSnapshot,
  type LogLedgerPayoffPaymentInput,
  type UpsertLedgerPayoffLoanInput,
} from "@/lib/supabase/types/ledger-payoff";

const ANCHOR_DEFAULTS = {
  reminder:
    "YNAB is reconciled. Bills are covered. Month-to-month shifts are normal data, not danger.",
  status_label: "Essentials Covered · Steady Ground",
  soft_numbers_mode: false,
};

function authError(error: Error | null): PostgrestError | null {
  return error
    ? ({ message: error.message, code: error.name } as PostgrestError)
    : null;
}

async function ledgerUser(supabase: SupabaseClient) {
  const { user, error } = await requireAuthUser(supabase);
  return {
    user,
    error: authError(error),
  };
}

function fail<T>(action: string, error: PostgrestError) {
  logSupabaseError(action, error);
  return { data: null as T | null, error };
}

export async function fetchLedgerSnapshot(
  supabase: SupabaseClient,
): Promise<{ data: LedgerSnapshot | null; error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { data: null, error: userError };

  const [anchorResult, groupsResult, itemsResult, entriesResult, winsResult] =
    await Promise.all([
      supabase
        .from("ledger_anchor")
        .select("user_id, reminder, status_label, soft_numbers_mode, updated_at")
        .eq("user_id", user.id)
        .maybeSingle()
        .returns<LedgerAnchor | null>(),
      supabase
        .from("ledger_groups")
        .select("id, user_id, name, sort_order, created_at, updated_at")
        .eq("user_id", user.id)
        .order("sort_order")
        .returns<LedgerGroup[]>(),
      supabase
        .from("ledger_items")
        .select("id, user_id, group_id, name, sort_order, created_at, updated_at")
        .eq("user_id", user.id)
        .order("sort_order")
        .returns<LedgerItem[]>(),
      supabase
        .from("ledger_entries")
        .select(
          "id, user_id, item_id, month_date, amount, context_note, created_at, updated_at",
        )
        .eq("user_id", user.id)
        .returns<LedgerEntry[]>(),
      supabase
        .from("ledger_wins")
        .select("id, user_id, win_text, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(8)
        .returns<LedgerWin[]>(),
    ]);

  const failure = [
    ["fetchLedgerAnchor", anchorResult.error],
    ["fetchLedgerGroups", groupsResult.error],
    ["fetchLedgerItems", itemsResult.error],
    ["fetchLedgerEntries", entriesResult.error],
    ["fetchLedgerWins", winsResult.error],
  ].find(([, queryError]) => queryError);

  if (failure?.[1]) {
    return fail("fetchLedgerSnapshot", failure[1] as PostgrestError);
  }

  return {
    data: {
      anchor: anchorResult.data ?? null,
      groups: groupsResult.data ?? [],
      items: itemsResult.data ?? [],
      entries: (entriesResult.data ?? []).map((entry) => ({
        ...entry,
        amount: Number(entry.amount),
      })),
      wins: winsResult.data ?? [],
    },
    error: null,
  };
}

export async function saveLedgerAnchor(
  supabase: SupabaseClient,
  input: Partial<Pick<LedgerAnchor, "reminder" | "status_label" | "soft_numbers_mode">>,
): Promise<{ data: LedgerAnchor | null; error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { data: null, error: userError };

  const result = await supabase
    .from("ledger_anchor")
    .upsert(
      {
        user_id: user.id,
        ...ANCHOR_DEFAULTS,
        ...input,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    )
    .select("user_id, reminder, status_label, soft_numbers_mode, updated_at")
    .single()
    .returns<LedgerAnchor>();

  if (result.error) return fail("saveLedgerAnchor", result.error);
  return { data: result.data, error: null };
}

export async function createLedgerWin(
  supabase: SupabaseClient,
  winText: string,
): Promise<{ data: LedgerWin | null; error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { data: null, error: userError };

  const trimmed = winText.trim();
  if (!trimmed) {
    return {
      data: null,
      error: { message: "Add a money win before saving.", code: "invalid_input" } as PostgrestError,
    };
  }

  const winResult = await supabase
    .from("ledger_wins")
    .insert({ user_id: user.id, win_text: trimmed })
    .select("id, user_id, win_text, created_at")
    .single()
    .returns<LedgerWin>();
  if (winResult.error) return fail("createLedgerWin", winResult.error);

  const logResult = await insertTidyPointLog(supabase, {
    user_id: user.id,
    points: 15,
    kind: "ledger_win",
    ledger_win_id: winResult.data.id,
    reason: `Money Win: ${trimmed}`,
    persist_reason: true,
  });

  if (logResult.error) {
    const rollback = await supabase
      .from("ledger_wins")
      .delete()
      .eq("id", winResult.data.id)
      .eq("user_id", user.id);
    if (rollback.error) {
      logSupabaseError("createLedgerWin rollback", rollback.error);
    }
    return { data: null, error: logResult.error };
  }

  return { data: winResult.data, error: null };
}

const STARTER_CATEGORIES = [
  {
    name: "Bills",
    items: ["Rent", "Utilities", "Mobile Phone", "Interest & Fees"],
  },
  { name: "Debt", items: ["Shinhan Loan", "OKSB1", "OKSB2"] },
  {
    name: "Credit Card Payments",
    items: ["Citibank Card", "KT Mobile Payment"],
  },
  {
    name: "Needs",
    items: [
      "Subscriptions",
      "Gym",
      "House Repairs",
      "Petcare",
      "Financial Services Fees",
      "Beauty",
      "Health & Medical",
      "Household Goods",
      "Groceries",
      "Transportation",
    ],
  },
  {
    name: "Wants / Joy",
    items: ["Dining & Cafes", "Creative & Yarn", "Fun Money"],
  },
];

export async function initializeLedgerStarterTemplate(
  supabase: SupabaseClient,
): Promise<{ data: true | null; error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { data: null, error: userError };

  const existing = await supabase
    .from("ledger_groups")
    .select("id")
    .eq("user_id", user.id)
    .limit(1);
  if (existing.error) return fail("initializeLedgerStarterTemplate check", existing.error);
  if (existing.data?.length) {
    return {
      data: null,
      error: { message: "Starter categories are only available on an empty Ledger.", code: "not_empty" } as PostgrestError,
    };
  }

  const groupResult = await supabase
    .from("ledger_groups")
    .insert(
      STARTER_CATEGORIES.map((category, sort_order) => ({
        user_id: user.id,
        name: category.name,
        sort_order,
      })),
    )
    .select("id, name")
    .order("sort_order")
    .returns<Array<Pick<LedgerGroup, "id" | "name">>>();
  if (groupResult.error) return fail("initializeLedgerStarterTemplate groups", groupResult.error);

  const itemRows = groupResult.data.flatMap((group, index) =>
    STARTER_CATEGORIES[index].items.map((name, sort_order) => ({
      user_id: user.id,
      group_id: group.id,
      name,
      sort_order,
    })),
  );
  const itemResult = await supabase.from("ledger_items").insert(itemRows);
  if (itemResult.error) {
    logSupabaseError("initializeLedgerStarterTemplate items", itemResult.error);
    const rollback = await supabase
      .from("ledger_groups")
      .delete()
      .eq("user_id", user.id)
      .in(
        "id",
        groupResult.data.map((group) => group.id),
      );
    if (rollback.error) {
      logSupabaseError("initializeLedgerStarterTemplate rollback", rollback.error);
    }
    return { data: null, error: itemResult.error };
  }

  return { data: true, error: null };
}

export async function createLedgerGroup(
  supabase: SupabaseClient,
  name: string,
): Promise<{ data: LedgerGroup | null; error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { data: null, error: userError };
  const result = await supabase
    .from("ledger_groups")
    .insert({ user_id: user.id, name: name.trim(), sort_order: Date.now() })
    .select("id, user_id, name, sort_order, created_at, updated_at")
    .single()
    .returns<LedgerGroup>();
  if (result.error) return fail("createLedgerGroup", result.error);
  return { data: result.data, error: null };
}

export async function updateLedgerGroup(
  supabase: SupabaseClient,
  id: string,
  name: string,
): Promise<{ data: LedgerGroup | null; error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { data: null, error: userError };
  const result = await supabase
    .from("ledger_groups")
    .update({ name: name.trim(), updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id, user_id, name, sort_order, created_at, updated_at")
    .single()
    .returns<LedgerGroup>();
  if (result.error) return fail("updateLedgerGroup", result.error);
  return { data: result.data, error: null };
}

export async function deleteLedgerGroup(
  supabase: SupabaseClient,
  id: string,
): Promise<{ error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { error: userError };
  const result = await supabase
    .from("ledger_groups")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (result.error) {
    logSupabaseError("deleteLedgerGroup", result.error);
    return { error: result.error };
  }
  return { error: null };
}

export async function createLedgerItem(
  supabase: SupabaseClient,
  groupId: string,
  name: string,
): Promise<{ data: LedgerItem | null; error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { data: null, error: userError };
  const result = await supabase
    .from("ledger_items")
    .insert({
      user_id: user.id,
      group_id: groupId,
      name: name.trim(),
      sort_order: Date.now(),
    })
    .select("id, user_id, group_id, name, sort_order, created_at, updated_at")
    .single()
    .returns<LedgerItem>();
  if (result.error) return fail("createLedgerItem", result.error);
  return { data: result.data, error: null };
}

export async function updateLedgerItem(
  supabase: SupabaseClient,
  id: string,
  name: string,
): Promise<{ data: LedgerItem | null; error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { data: null, error: userError };
  const result = await supabase
    .from("ledger_items")
    .update({ name: name.trim(), updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id, user_id, group_id, name, sort_order, created_at, updated_at")
    .single()
    .returns<LedgerItem>();
  if (result.error) return fail("updateLedgerItem", result.error);
  return { data: result.data, error: null };
}

export async function deleteLedgerItem(
  supabase: SupabaseClient,
  id: string,
): Promise<{ error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { error: userError };
  const result = await supabase
    .from("ledger_items")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (result.error) {
    logSupabaseError("deleteLedgerItem", result.error);
    return { error: result.error };
  }
  return { error: null };
}

export async function upsertLedgerEntry(
  supabase: SupabaseClient,
  input: Pick<LedgerEntry, "item_id" | "month_date" | "amount" | "context_note">,
): Promise<{ data: LedgerEntry | null; error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { data: null, error: userError };
  const result = await supabase
    .from("ledger_entries")
    .upsert(
      {
        ...input,
        user_id: user.id,
        context_note: input.context_note?.trim() || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,item_id,month_date" },
    )
    .select(
      "id, user_id, item_id, month_date, amount, context_note, created_at, updated_at",
    )
    .single()
    .returns<LedgerEntry>();
  if (result.error) return fail("upsertLedgerEntry", result.error);
  return { data: { ...result.data, amount: Number(result.data.amount) }, error: null };
}

export async function deleteLedgerEntry(
  supabase: SupabaseClient,
  itemId: string,
  monthDate: string,
): Promise<{ error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { error: userError };
  const result = await supabase
    .from("ledger_entries")
    .delete()
    .eq("user_id", user.id)
    .eq("item_id", itemId)
    .eq("month_date", monthDate);
  if (result.error) {
    logSupabaseError("deleteLedgerEntry", result.error);
    return { error: result.error };
  }
  return { error: null };
}

function parseCalmPrefs(raw: unknown): LedgerPayoffCalmPrefs {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_LEDGER_PAYOFF_CALM_PREFS };
  const prefs = raw as Record<string, unknown>;
  return {
    showRemainingBalance:
      typeof prefs.showRemainingBalance === "boolean"
        ? prefs.showRemainingBalance
        : DEFAULT_LEDGER_PAYOFF_CALM_PREFS.showRemainingBalance,
    showRemainingLifetimeInterest:
      typeof prefs.showRemainingLifetimeInterest === "boolean"
        ? prefs.showRemainingLifetimeInterest
        : DEFAULT_LEDGER_PAYOFF_CALM_PREFS.showRemainingLifetimeInterest,
    showOriginalPayoffDate:
      typeof prefs.showOriginalPayoffDate === "boolean"
        ? prefs.showOriginalPayoffDate
        : DEFAULT_LEDGER_PAYOFF_CALM_PREFS.showOriginalPayoffDate,
    showFullAmortizationSchedule:
      typeof prefs.showFullAmortizationSchedule === "boolean"
        ? prefs.showFullAmortizationSchedule
        : DEFAULT_LEDGER_PAYOFF_CALM_PREFS.showFullAmortizationSchedule,
    maskKrwAmounts:
      typeof prefs.maskKrwAmounts === "boolean"
        ? prefs.maskKrwAmounts
        : DEFAULT_LEDGER_PAYOFF_CALM_PREFS.maskKrwAmounts,
  };
}

function mapPayoffLoan(row: LedgerPayoffLoan): LedgerPayoffLoan {
  const payment_day_of_month =
    row.payment_day_of_month != null
      ? Number(row.payment_day_of_month)
      : null;
  return {
    ...row,
    original_principal: Number(row.original_principal),
    current_principal: Number(row.current_principal),
    annual_interest_rate: Number(row.annual_interest_rate),
    term_months: Number(row.term_months),
    payment_day_of_month,
    interest_basis: row.interest_basis ?? "actual_365",
    custom_monthly_payment:
      row.custom_monthly_payment != null
        ? Number(row.custom_monthly_payment)
        : null,
    prepayment_fee_rate: Number(row.prepayment_fee_rate),
    calm_prefs: parseCalmPrefs(row.calm_prefs),
  };
}

function mapPayoffPayment(row: LedgerPayoffPayment): LedgerPayoffPayment {
  return {
    ...row,
    principal_amount: Number(row.principal_amount),
    interest_amount: Number(row.interest_amount),
    extra_principal: Number(row.extra_principal),
    prepayment_fee: Number(row.prepayment_fee),
  };
}

function mapPayoffMilestone(row: LedgerPayoffMilestone): LedgerPayoffMilestone {
  return {
    ...row,
    target_remaining_balance:
      row.target_remaining_balance != null
        ? Number(row.target_remaining_balance)
        : null,
    target_percent_paid:
      row.target_percent_paid != null ? Number(row.target_percent_paid) : null,
    bonus_points: Number(row.bonus_points),
  };
}

const PAYOFF_LOAN_SELECT =
  "id, user_id, name, linked_ledger_item_id, amortization_type, original_principal, current_principal, annual_interest_rate, term_months, start_date, payment_day_of_month, interest_basis, custom_monthly_payment, prepayment_fee_rate, fee_free_after_date, calm_prefs, sort_order, created_at, updated_at";

export async function fetchLedgerPayoffSnapshot(
  supabase: SupabaseClient,
): Promise<{ data: LedgerPayoffSnapshot | null; error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { data: null, error: userError };

  const [loansResult, milestonesResult, paymentsResult] = await Promise.all([
    supabase
      .from("ledger_payoff_loans")
      .select(PAYOFF_LOAN_SELECT)
      .eq("user_id", user.id)
      .order("sort_order")
      .returns<LedgerPayoffLoan[]>(),
    supabase
      .from("ledger_payoff_milestones")
      .select(
        "id, user_id, loan_id, title, target_remaining_balance, target_percent_paid, bonus_points, achieved_at, sort_order, created_at, updated_at",
      )
      .eq("user_id", user.id)
      .order("sort_order")
      .returns<LedgerPayoffMilestone[]>(),
    supabase
      .from("ledger_payoff_payments")
      .select(
        "id, user_id, loan_id, payment_date, payment_kind, schedule_period, principal_amount, interest_amount, extra_principal, prepayment_fee, interest_dividend_choice, note, created_at",
      )
      .eq("user_id", user.id)
      .order("payment_date", { ascending: false })
      .returns<LedgerPayoffPayment[]>(),
  ]);

  const failure = [
    ["fetchLedgerPayoffLoans", loansResult.error],
    ["fetchLedgerPayoffMilestones", milestonesResult.error],
    ["fetchLedgerPayoffPayments", paymentsResult.error],
  ].find(([, queryError]) => queryError);

  if (failure?.[1]) {
    return fail("fetchLedgerPayoffSnapshot", failure[1] as PostgrestError);
  }

  return {
    data: {
      loans: (loansResult.data ?? []).map(mapPayoffLoan),
      milestones: (milestonesResult.data ?? []).map(mapPayoffMilestone),
      payments: (paymentsResult.data ?? []).map(mapPayoffPayment),
    },
    error: null,
  };
}

export async function upsertLedgerPayoffLoan(
  supabase: SupabaseClient,
  input: UpsertLedgerPayoffLoanInput,
): Promise<{ data: LedgerPayoffLoan | null; error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { data: null, error: userError };

  const feeFree =
    input.fee_free_after_date?.trim() ||
    defaultFeeFreeAfterDate(input.start_date);

  const calm_prefs = {
    ...DEFAULT_LEDGER_PAYOFF_CALM_PREFS,
    ...input.calm_prefs,
  };

  const paymentDay =
    input.payment_day_of_month != null
      ? Math.min(31, Math.max(1, Math.round(input.payment_day_of_month)))
      : defaultPaymentDayOfMonth(input.start_date);

  const baseRow = {
    user_id: user.id,
    name: input.name.trim(),
    linked_ledger_item_id: input.linked_ledger_item_id ?? null,
    amortization_type: input.amortization_type,
    original_principal: Math.round(input.original_principal),
    current_principal: Math.round(input.current_principal),
    annual_interest_rate: input.annual_interest_rate,
    term_months: Math.round(input.term_months),
    start_date: input.start_date,
    payment_day_of_month: paymentDay,
    interest_basis: input.interest_basis ?? "actual_365",
    custom_monthly_payment:
      input.custom_monthly_payment != null
        ? Math.round(input.custom_monthly_payment)
        : null,
    prepayment_fee_rate: input.prepayment_fee_rate ?? 0,
    fee_free_after_date: feeFree,
    calm_prefs,
    updated_at: new Date().toISOString(),
  };

  const result = input.id
    ? await supabase
        .from("ledger_payoff_loans")
        .update(baseRow)
        .eq("id", input.id)
        .eq("user_id", user.id)
        .select(PAYOFF_LOAN_SELECT)
        .single()
    : await supabase
        .from("ledger_payoff_loans")
        .insert({ ...baseRow, sort_order: 0 })
        .select(PAYOFF_LOAN_SELECT)
        .single();

  if (result.error) return fail("upsertLedgerPayoffLoan", result.error);
  return { data: mapPayoffLoan(result.data as LedgerPayoffLoan), error: null };
}

export async function deleteLedgerPayoffLoan(
  supabase: SupabaseClient,
  loanId: string,
): Promise<{ error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { error: userError };
  const result = await supabase
    .from("ledger_payoff_loans")
    .delete()
    .eq("id", loanId)
    .eq("user_id", user.id);
  if (result.error) {
    logSupabaseError("deleteLedgerPayoffLoan", result.error);
    return { error: result.error };
  }
  return { error: null };
}

export async function saveLedgerPayoffCalmPrefs(
  supabase: SupabaseClient,
  loanId: string,
  calm_prefs: LedgerPayoffCalmPrefs,
): Promise<{ data: LedgerPayoffLoan | null; error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { data: null, error: userError };

  const result = await supabase
    .from("ledger_payoff_loans")
    .update({
      calm_prefs,
      updated_at: new Date().toISOString(),
    })
    .eq("id", loanId)
    .eq("user_id", user.id)
    .select(PAYOFF_LOAN_SELECT)
    .single();

  if (result.error) return fail("saveLedgerPayoffCalmPrefs", result.error);
  return { data: mapPayoffLoan(result.data as LedgerPayoffLoan), error: null };
}

export async function replaceLedgerPayoffMilestones(
  supabase: SupabaseClient,
  loanId: string,
  milestones: Array<{
    id?: string;
    title: string;
    target_remaining_balance?: number | null;
    target_percent_paid?: number | null;
    bonus_points: number;
  }>,
): Promise<{
  data: LedgerPayoffMilestone[] | null;
  error: PostgrestError | null;
}> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { data: null, error: userError };

  const del = await supabase
    .from("ledger_payoff_milestones")
    .delete()
    .eq("loan_id", loanId)
    .eq("user_id", user.id)
    .is("achieved_at", null);
  if (del.error) return fail("replaceLedgerPayoffMilestones delete", del.error);

  if (!milestones.length) return { data: [], error: null };

  const rows = milestones.map((milestone, sort_order) => ({
    user_id: user.id,
    loan_id: loanId,
    title: milestone.title.trim(),
    target_remaining_balance:
      milestone.target_remaining_balance != null
        ? Math.round(milestone.target_remaining_balance)
        : null,
    target_percent_paid: milestone.target_percent_paid ?? null,
    bonus_points: Math.round(milestone.bonus_points),
    sort_order,
  }));

  const insert = await supabase
    .from("ledger_payoff_milestones")
    .insert(rows)
    .select(
      "id, user_id, loan_id, title, target_remaining_balance, target_percent_paid, bonus_points, achieved_at, sort_order, created_at, updated_at",
    )
    .returns<LedgerPayoffMilestone[]>();

  if (insert.error) return fail("replaceLedgerPayoffMilestones insert", insert.error);
  return { data: (insert.data ?? []).map(mapPayoffMilestone), error: null };
}

function milestoneReached(
  loan: LedgerPayoffLoan,
  milestone: LedgerPayoffMilestone,
  newPrincipal: number,
): boolean {
  if (milestone.target_remaining_balance != null) {
    return newPrincipal <= milestone.target_remaining_balance;
  }
  if (milestone.target_percent_paid != null && loan.original_principal > 0) {
    const paidPercent =
      ((loan.original_principal - newPrincipal) / loan.original_principal) * 100;
    return paidPercent >= milestone.target_percent_paid;
  }
  return false;
}

export async function logLedgerPayoffPayment(
  supabase: SupabaseClient,
  input: LogLedgerPayoffPaymentInput,
): Promise<{
  data: {
    payment: LedgerPayoffPayment;
    loan: LedgerPayoffLoan;
    milestoneBonuses: LedgerPayoffMilestone[];
    pointsAwarded: number;
  } | null;
  error: PostgrestError | null;
}> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { data: null, error: userError };

  const loanResult = await supabase
    .from("ledger_payoff_loans")
    .select(PAYOFF_LOAN_SELECT)
    .eq("id", input.loan_id)
    .eq("user_id", user.id)
    .maybeSingle()
    .returns<LedgerPayoffLoan | null>();

  if (loanResult.error) return fail("logLedgerPayoffPayment loan", loanResult.error);
  if (!loanResult.data) {
    return {
      data: null,
      error: { message: "Loan not found.", code: "not_found" } as PostgrestError,
    };
  }

  const loan = mapPayoffLoan(loanResult.data);
  const extra = Math.round(input.extra_principal);
  const principal = Math.round(input.principal_amount ?? 0);
  const interest = Math.round(input.interest_amount ?? 0);
  const totalPrincipalReduction = principal + extra;

  const prepaymentFee = calculatePrepaymentFee(
    extra,
    loan.prepayment_fee_rate,
    input.payment_date,
    loan.start_date,
    loan.fee_free_after_date,
  );

  const paymentInsert = await supabase
    .from("ledger_payoff_payments")
    .insert({
      user_id: user.id,
      loan_id: input.loan_id,
      payment_date: input.payment_date,
      payment_kind: input.payment_kind ?? (extra > 0 ? "extra_principal" : "scheduled"),
      schedule_period: input.schedule_period ?? null,
      principal_amount: principal,
      interest_amount: interest,
      extra_principal: extra,
      prepayment_fee: prepaymentFee,
      interest_dividend_choice: input.interest_dividend_choice ?? null,
      note: input.note?.trim() || null,
    })
    .select(
      "id, user_id, loan_id, payment_date, payment_kind, schedule_period, principal_amount, interest_amount, extra_principal, prepayment_fee, interest_dividend_choice, note, created_at",
    )
    .single()
    .returns<LedgerPayoffPayment>();

  if (paymentInsert.error) {
    return fail("logLedgerPayoffPayment insert", paymentInsert.error);
  }
  const payment = mapPayoffPayment(paymentInsert.data);

  const newPrincipal = Math.max(
    loan.current_principal - totalPrincipalReduction,
    0,
  );

  const loanUpdate = await supabase
    .from("ledger_payoff_loans")
    .update({
      current_principal: newPrincipal,
      updated_at: new Date().toISOString(),
    })
    .eq("id", loan.id)
    .eq("user_id", user.id)
    .select(PAYOFF_LOAN_SELECT)
    .single();

  if (loanUpdate.error) {
    await supabase.from("ledger_payoff_payments").delete().eq("id", payment.id);
    return fail("logLedgerPayoffPayment update loan", loanUpdate.error);
  }

  let pointsAwarded = 0;

  if (extra > 0) {
    const logResult = await insertTidyPointLog(supabase, {
      user_id: user.id,
      points: 25,
      kind: "ledger_payoff",
      ledger_payoff_payment_id: payment.id,
      reason: `Extra principal · ${loan.name}`,
      persist_reason: true,
    });
    if (logResult.error) {
      await supabase.from("ledger_payoff_payments").delete().eq("id", payment.id);
      await supabase
        .from("ledger_payoff_loans")
        .update({ current_principal: loan.current_principal })
        .eq("id", loan.id);
      return fail("logLedgerPayoffPayment points", logResult.error);
    }
    pointsAwarded += 25;
  }

  const milestonesResult = await supabase
    .from("ledger_payoff_milestones")
    .select(
      "id, user_id, loan_id, title, target_remaining_balance, target_percent_paid, bonus_points, achieved_at, sort_order, created_at, updated_at",
    )
    .eq("loan_id", loan.id)
    .eq("user_id", user.id)
    .is("achieved_at", null)
    .returns<LedgerPayoffMilestone[]>();

  const milestoneBonuses: LedgerPayoffMilestone[] = [];

  if (!milestonesResult.error && milestonesResult.data) {
    for (const raw of milestonesResult.data) {
      const milestone = mapPayoffMilestone(raw);
      if (!milestoneReached(loan, milestone, newPrincipal)) continue;

      const achieved = await supabase
        .from("ledger_payoff_milestones")
        .update({ achieved_at: new Date().toISOString() })
        .eq("id", milestone.id)
        .eq("user_id", user.id)
        .is("achieved_at", null)
        .select(
          "id, user_id, loan_id, title, target_remaining_balance, target_percent_paid, bonus_points, achieved_at, sort_order, created_at, updated_at",
        )
        .maybeSingle();

      if (achieved.error || !achieved.data) continue;

      const logMilestone = await insertTidyPointLog(supabase, {
        user_id: user.id,
        points: milestone.bonus_points,
        kind: "ledger_payoff",
        ledger_payoff_milestone_id: milestone.id,
        reason: `Payoff milestone · ${milestone.title}`,
        persist_reason: true,
      });
      if (logMilestone.error) continue;

      pointsAwarded += milestone.bonus_points;
      milestoneBonuses.push(mapPayoffMilestone(achieved.data));
    }
  }

  if (input.sync_linked_ledger && loan.linked_ledger_item_id) {
    const monthKey = `${input.payment_date.slice(0, 7)}-01`;
    const paymentTotal = principal + interest + extra + prepaymentFee;
    const existing = await supabase
      .from("ledger_entries")
      .select("amount")
      .eq("user_id", user.id)
      .eq("item_id", loan.linked_ledger_item_id)
      .eq("month_date", monthKey)
      .maybeSingle();

    const prior = existing.data?.amount != null ? Number(existing.data.amount) : 0;
    await upsertLedgerEntry(supabase, {
      item_id: loan.linked_ledger_item_id,
      month_date: monthKey,
      amount: Math.round(prior + paymentTotal),
      context_note: input.note ?? `Payoff sync · ${loan.name}`,
    });
  }

  return {
    data: {
      payment,
      loan: mapPayoffLoan(loanUpdate.data as LedgerPayoffLoan),
      milestoneBonuses,
      pointsAwarded,
    },
    error: null,
  };
}

export async function upsertLedgerPayoffScheduleOverride(
  supabase: SupabaseClient,
  input: {
    loan_id: string;
    schedule_period: string;
    principal_amount: number;
    interest_amount: number;
    note?: string | null;
  },
): Promise<{ data: LedgerPayoffPayment | null; error: PostgrestError | null }> {
  const { user, error: userError } = await ledgerUser(supabase);
  if (userError || !user) return { data: null, error: userError };

  const period = input.schedule_period.slice(0, 7) + "-01";
  const existing = await supabase
    .from("ledger_payoff_payments")
    .select("id")
    .eq("user_id", user.id)
    .eq("loan_id", input.loan_id)
    .eq("payment_kind", "manual_override")
    .eq("schedule_period", period)
    .maybeSingle();

  const payload = {
    user_id: user.id,
    loan_id: input.loan_id,
    payment_date: period,
    payment_kind: "manual_override" as const,
    schedule_period: period,
    principal_amount: Math.round(input.principal_amount),
    interest_amount: Math.round(input.interest_amount),
    extra_principal: 0,
    prepayment_fee: 0,
    note: input.note?.trim() || null,
  };

  const result = existing.data?.id
    ? await supabase
        .from("ledger_payoff_payments")
        .update(payload)
        .eq("id", existing.data.id)
        .select(
          "id, user_id, loan_id, payment_date, payment_kind, schedule_period, principal_amount, interest_amount, extra_principal, prepayment_fee, interest_dividend_choice, note, created_at",
        )
        .single()
    : await supabase
        .from("ledger_payoff_payments")
        .insert(payload)
        .select(
          "id, user_id, loan_id, payment_date, payment_kind, schedule_period, principal_amount, interest_amount, extra_principal, prepayment_fee, interest_dividend_choice, note, created_at",
        )
        .single();

  if (result.error) return fail("upsertLedgerPayoffScheduleOverride", result.error);
  return { data: mapPayoffPayment(result.data as LedgerPayoffPayment), error: null };
}
