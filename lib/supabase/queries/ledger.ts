import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "@/lib/supabase/errors";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import { insertTidyPointLog } from "@/lib/supabase/tidy-point-log";
import type {
  LedgerAnchor,
  LedgerEntry,
  LedgerGroup,
  LedgerItem,
  LedgerSnapshot,
  LedgerWin,
} from "@/lib/supabase/types/ledger";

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
