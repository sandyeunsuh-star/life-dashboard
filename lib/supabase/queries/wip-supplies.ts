import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "@/lib/supabase/errors";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import type {
  WipProjectSupply,
  WipProjectSupplyInput,
} from "@/lib/supabase/types/wip-bench";

const SUPPLY_SELECT =
  "id, wip_project_id, inventory_item_id, quantity_used, deducted_from_inventory";

function authError(error: Error | null): PostgrestError | null {
  return error
    ? ({ message: error.message, code: error.name } as PostgrestError)
    : null;
}

function normalizeSupply(row: Record<string, unknown>): WipProjectSupply {
  return {
    id: String(row.id),
    inventory_item_id: String(row.inventory_item_id),
    quantity_used: Number(row.quantity_used) || 1,
    deducted_from_inventory: Boolean(row.deducted_from_inventory),
  };
}

export async function listWipProjectSupplies(
  supabase: SupabaseClient,
  wipProjectId: string,
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const { data, error } = await supabase
    .from("wip_project_supplies")
    .select(SUPPLY_SELECT)
    .eq("user_id", user.id)
    .eq("wip_project_id", wipProjectId)
    .order("created_at", { ascending: true });
  if (error) {
    logSupabaseError("listWipProjectSupplies", error);
    return { data: null, error };
  }
  return {
    data: (data ?? []).map((row) => normalizeSupply(row as Record<string, unknown>)),
    error: null,
  };
}

export async function listAllWipProjectSupplies(supabase: SupabaseClient) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const { data, error } = await supabase
    .from("wip_project_supplies")
    .select(`${SUPPLY_SELECT}, wip_project_id`)
    .eq("user_id", user.id);
  if (error) {
    logSupabaseError("listAllWipProjectSupplies", error);
    return { data: null, error };
  }
  const byProject = new Map<string, WipProjectSupply[]>();
  for (const row of data ?? []) {
    const projectId = String((row as { wip_project_id: string }).wip_project_id);
    const list = byProject.get(projectId) ?? [];
    list.push(normalizeSupply(row as Record<string, unknown>));
    byProject.set(projectId, list);
  }
  return { data: byProject, error: null };
}

export async function replaceWipProjectSupplies(
  supabase: SupabaseClient,
  wipProjectId: string,
  supplies: WipProjectSupplyInput[],
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const deduped = new Map<string, WipProjectSupplyInput>();
  for (const supply of supplies) {
    const id = supply.inventory_item_id.trim();
    if (!id) continue;
    const existing = deduped.get(id);
    deduped.set(id, {
      inventory_item_id: id,
      quantity_used: Math.max(1, supply.quantity_used || 1),
      deducted_from_inventory:
        existing?.deducted_from_inventory || supply.deducted_from_inventory || false,
    });
  }
  const next = [...deduped.values()];

  const { data: existingRows, error: existingError } = await supabase
    .from("wip_project_supplies")
    .select("id, inventory_item_id, deducted_from_inventory")
    .eq("user_id", user.id)
    .eq("wip_project_id", wipProjectId);
  if (existingError) {
    logSupabaseError("replaceWipProjectSupplies read", existingError);
    return { data: null, error: existingError };
  }

  const preservedDeductions = new Map(
    (existingRows ?? []).map((row) => [
      String((row as { inventory_item_id: string }).inventory_item_id),
      Boolean((row as { deducted_from_inventory: boolean }).deducted_from_inventory),
    ]),
  );

  const inventoryIds = next.map((entry) => entry.inventory_item_id);
  if (inventoryIds.length) {
    const { data: items, error: itemsError } = await supabase
      .from("inventory_items")
      .select("id")
      .eq("user_id", user.id)
      .in("id", inventoryIds);
    if (itemsError) {
      logSupabaseError("replaceWipProjectSupplies inventory", itemsError);
      return { data: null, error: itemsError };
    }
    if ((items ?? []).length !== inventoryIds.length) {
      return {
        data: null,
        error: {
          message: "One or more linked inventory items are no longer available.",
          code: "validation_error",
        } as PostgrestError,
      };
    }
  }

  const { error: deleteError } = await supabase
    .from("wip_project_supplies")
    .delete()
    .eq("user_id", user.id)
    .eq("wip_project_id", wipProjectId);
  if (deleteError) {
    logSupabaseError("replaceWipProjectSupplies delete", deleteError);
    return { data: null, error: deleteError };
  }

  if (!next.length) {
    await supabase
      .from("wip_projects")
      .update({ linked_inventory_ids: [], updated_at: new Date().toISOString() })
      .eq("id", wipProjectId)
      .eq("user_id", user.id);
    return { data: [] as WipProjectSupply[], error: null };
  }

  const { data, error } = await supabase
    .from("wip_project_supplies")
    .insert(
      next.map((supply) => ({
        user_id: user.id,
        wip_project_id: wipProjectId,
        inventory_item_id: supply.inventory_item_id,
        quantity_used: Math.max(1, supply.quantity_used),
        deducted_from_inventory:
          preservedDeductions.get(supply.inventory_item_id) ??
          Boolean(supply.deducted_from_inventory),
        updated_at: new Date().toISOString(),
      })),
    )
    .select(SUPPLY_SELECT);
  if (error) {
    logSupabaseError("replaceWipProjectSupplies insert", error);
    return { data: null, error };
  }

  const linkedIds = next.map((entry) => entry.inventory_item_id);
  await supabase
    .from("wip_projects")
    .update({
      linked_inventory_ids: linkedIds,
      updated_at: new Date().toISOString(),
    })
    .eq("id", wipProjectId)
    .eq("user_id", user.id);

  return {
    data: (data ?? []).map((row) => normalizeSupply(row as Record<string, unknown>)),
    error: null,
  };
}

export async function deductWipSupplyFromStash(
  supabase: SupabaseClient,
  supplyId: string,
  options?: { keepScraps?: boolean; scrapNote?: string | null },
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const { data, error } = await supabase.rpc("deduct_wip_supply_from_stash", {
    p_supply_id: supplyId,
    p_keep_scraps: Boolean(options?.keepScraps),
    p_scrap_note: options?.scrapNote?.trim() || null,
  });
  if (error) {
    logSupabaseError("deductWipSupplyFromStash", error);
    return { data: null, error };
  }
  return {
    data: normalizeSupply(data as Record<string, unknown>),
    error: null,
  };
}