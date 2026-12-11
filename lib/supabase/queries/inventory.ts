import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "@/lib/supabase/errors";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import {
  applyCustomFieldStorageKeyChanges,
  normalizeCustomFieldDefs,
  reconcileCustomFieldDefinitions,
} from "@/lib/inventory/custom-field-defs";
import { normalizeInventoryPurchaseDate } from "@/lib/inventory/purchase-date";
import type {
  InventoryCollection,
  InventoryCollectionInput,
  InventoryCustomFieldDef,
  InventoryItem,
  InventoryItemInput,
} from "@/lib/supabase/types/inventory";

const COLLECTION_SELECT =
  "id, user_id, title, subtitle, description, icon, cover_image_url, custom_field_defs, created_at, updated_at";
const ITEM_SELECT =
  "id, user_id, collection_id, name, status, quantity, has_scraps, scrap_note, image_url, color_hex, tags, notes, purchase_date, custom_fields, created_at, updated_at";

function normalizeInventoryCollection(row: InventoryCollection): InventoryCollection {
  return {
    ...row,
    custom_field_defs: normalizeCustomFieldDefs(row.custom_field_defs),
  };
}

function normalizeInventoryItem(row: InventoryItem): InventoryItem {
  const status = row.status === "wishlist" ? "wishlist" : "owned";
  if (status === "wishlist") {
    return {
      ...row,
      status,
      quantity: 0,
      has_scraps: false,
      scrap_note: null,
      purchase_date: normalizeInventoryPurchaseDate(row.purchase_date ?? null),
    };
  }
  const quantity = Number.isFinite(row.quantity) ? row.quantity : 1;
  return {
    ...row,
    status,
    quantity: quantity < 0 ? 0 : quantity,
    has_scraps: Boolean(row.has_scraps),
    scrap_note: row.scrap_note?.trim() || null,
    purchase_date: normalizeInventoryPurchaseDate(row.purchase_date ?? null),
  };
}

function inventoryPayloadFromInput(input: InventoryItemInput) {
  const status = input.status === "wishlist" ? "wishlist" : "owned";
  if (status === "wishlist") {
    return {
      quantity: 0,
      has_scraps: false,
      scrap_note: null,
    };
  }
  let quantity = Math.max(0, Math.floor(input.quantity ?? 1));
  const hasScraps = Boolean(input.has_scraps);
  if (quantity === 0 && !hasScraps) {
    quantity = 1;
  }
  return {
    quantity,
    has_scraps: hasScraps,
    scrap_note: hasScraps ? input.scrap_note?.trim() || null : null,
  };
}

function authError(error: Error | null): PostgrestError | null {
  return error
    ? ({ message: error.message, code: error.name } as PostgrestError)
    : null;
}

function report(action: string, error: PostgrestError) {
  logSupabaseError(action, error);
  return { data: null, error };
}

export async function fetchInventorySnapshot(supabase: SupabaseClient) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) {
    return {
      data: null,
      error: authError(userError),
    };
  }

  const [collectionsResult, itemsResult] = await Promise.all([
    supabase
      .from("inventory_collections")
      .select(COLLECTION_SELECT)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .returns<InventoryCollection[]>(),
    supabase
      .from("inventory_items")
      .select(ITEM_SELECT)
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .returns<InventoryItem[]>(),
  ]);
  if (collectionsResult.error) return report("fetchInventoryCollections", collectionsResult.error);
  if (itemsResult.error) return report("fetchInventoryItems", itemsResult.error);

  return {
    data: {
      collections: (collectionsResult.data ?? []).map((row) =>
        normalizeInventoryCollection(row),
      ),
      items: (itemsResult.data ?? []).map((row) => normalizeInventoryItem(row)),
    },
    error: null,
  };
}

export async function saveInventoryCollection(
  supabase: SupabaseClient,
  input: InventoryCollectionInput,
  id?: string,
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };
  if (!input.title.trim()) {
    return {
      data: null,
      error: { message: "Collection title is required.", code: "validation_error" } as PostgrestError,
    };
  }

  const payload = {
    user_id: user.id,
    title: input.title.trim(),
    subtitle: input.subtitle?.trim() || null,
    description: input.description?.trim() || null,
    icon: input.icon?.trim() || null,
    cover_image_url: input.cover_image_url?.trim() || null,
    custom_field_defs: normalizeCustomFieldDefs(input.custom_field_defs),
    updated_at: new Date().toISOString(),
  };
  const result = id
    ? await supabase
        .from("inventory_collections")
        .update(payload)
        .eq("id", id)
        .eq("user_id", user.id)
        .select(COLLECTION_SELECT)
        .single()
        .returns<InventoryCollection>()
    : await supabase
        .from("inventory_collections")
        .insert(payload)
        .select(COLLECTION_SELECT)
        .single()
        .returns<InventoryCollection>();
  if (result.error) {
    logSupabaseError("saveInventoryCollection", result.error);
    return { data: null, error: result.error };
  }
  return {
    data: result.data ? normalizeInventoryCollection(result.data) : null,
    error: null,
  };
}

function customFieldsEqual(
  left: Record<string, string>,
  right: Record<string, string>,
): boolean {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) return false;
  return leftKeys.every((key) => left[key] === right[key]);
}

export async function saveInventoryCollectionCustomFieldDefs(
  supabase: SupabaseClient,
  collectionId: string,
  previousDefs: InventoryCustomFieldDef[],
  nextDefs: InventoryCustomFieldDef[],
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const previous = normalizeCustomFieldDefs(previousDefs);
  const next = normalizeCustomFieldDefs(nextDefs);
  const { definitions, removedKeys, keyMigrations } = reconcileCustomFieldDefinitions(
    previous,
    next,
  );
  const needsItemSync = removedKeys.length > 0 || keyMigrations.length > 0;

  const collectionResult = await supabase
    .from("inventory_collections")
    .update({
      custom_field_defs: definitions,
      updated_at: new Date().toISOString(),
    })
    .eq("id", collectionId)
    .eq("user_id", user.id)
    .select(COLLECTION_SELECT)
    .single()
    .returns<InventoryCollection>();
  if (collectionResult.error) {
    logSupabaseError("saveInventoryCollectionCustomFieldDefs", collectionResult.error);
    return { data: null, error: collectionResult.error };
  }

  const updatedItems: InventoryItem[] = [];
  if (needsItemSync) {
    const itemsResult = await supabase
      .from("inventory_items")
      .select(ITEM_SELECT)
      .eq("collection_id", collectionId)
      .eq("user_id", user.id)
      .returns<InventoryItem[]>();
    if (itemsResult.error) {
      logSupabaseError("saveInventoryCollectionCustomFieldDefs", itemsResult.error);
      return { data: null, error: itemsResult.error };
    }

    for (const row of itemsResult.data ?? []) {
      const item = normalizeInventoryItem(row);
      const nextCustomFields = applyCustomFieldStorageKeyChanges(
        item.custom_fields,
        removedKeys,
        keyMigrations,
      );
      if (customFieldsEqual(item.custom_fields, nextCustomFields)) continue;

      const itemResult = await supabase
        .from("inventory_items")
        .update({
          custom_fields: nextCustomFields,
          updated_at: new Date().toISOString(),
        })
        .eq("id", item.id)
        .eq("user_id", user.id)
        .select(ITEM_SELECT)
        .single()
        .returns<InventoryItem>();
      if (itemResult.error) {
        logSupabaseError("saveInventoryCollectionCustomFieldDefs", itemResult.error);
        return { data: null, error: itemResult.error };
      }
      if (itemResult.data) {
        updatedItems.push(normalizeInventoryItem(itemResult.data));
      }
    }
  }

  return {
    data: {
      collection: collectionResult.data
        ? normalizeInventoryCollection(collectionResult.data)
        : null,
      updatedItems,
    },
    error: null,
  };
}

export async function deleteInventoryCollection(
  supabase: SupabaseClient,
  id: string,
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { error: authError(userError) };
  const result = await supabase
    .from("inventory_collections")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (result.error) logSupabaseError("deleteInventoryCollection", result.error);
  return { error: result.error };
}

export async function saveInventoryItem(
  supabase: SupabaseClient,
  input: InventoryItemInput,
  id?: string,
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };
  if (!input.name.trim()) {
    return {
      data: null,
      error: { message: "Item name is required.", code: "validation_error" } as PostgrestError,
    };
  }
  const quantityFields = inventoryPayloadFromInput(input);
  const payload = {
    user_id: user.id,
    collection_id: input.collection_id,
    name: input.name.trim(),
    status: input.status === "wishlist" ? "wishlist" : "owned",
    ...quantityFields,
    image_url: input.image_url?.trim() || null,
    color_hex: input.color_hex?.trim() || null,
    tags: input.tags.map((tag) => tag.trim()).filter(Boolean),
    notes: input.notes?.trim() || null,
    purchase_date: normalizeInventoryPurchaseDate(input.purchase_date ?? null),
    custom_fields: input.custom_fields,
    updated_at: new Date().toISOString(),
  };
  const result = id
    ? await supabase
        .from("inventory_items")
        .update(payload)
        .eq("id", id)
        .eq("user_id", user.id)
        .select(ITEM_SELECT)
        .single()
        .returns<InventoryItem>()
    : await supabase
        .from("inventory_items")
        .insert(payload)
        .select(ITEM_SELECT)
        .single()
        .returns<InventoryItem>();
  if (result.error) {
    logSupabaseError("saveInventoryItem", result.error);
    return { data: null, error: result.error };
  }
  return {
    data: result.data ? normalizeInventoryItem(result.data) : null,
    error: null,
  };
}

export async function patchInventoryItemScraps(
  supabase: SupabaseClient,
  id: string,
  patch: { has_scraps: boolean; scrap_note?: string | null },
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const { data: existing, error: readError } = await supabase
    .from("inventory_items")
    .select(ITEM_SELECT)
    .eq("id", id)
    .eq("user_id", user.id)
    .single()
    .returns<InventoryItem>();
  if (readError || !existing) {
    return { data: null, error: readError };
  }
  if (existing.status === "wishlist") {
    return {
      data: null,
      error: {
        message: "Wishlist items cannot have scraps.",
        code: "validation_error",
      } as PostgrestError,
    };
  }

  const result = await supabase
    .from("inventory_items")
    .update({
      has_scraps: patch.has_scraps,
      scrap_note: patch.has_scraps ? patch.scrap_note?.trim() || null : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(ITEM_SELECT)
    .single()
    .returns<InventoryItem>();
  if (result.error) {
    logSupabaseError("patchInventoryItemScraps", result.error);
    return { data: null, error: result.error };
  }
  return {
    data: result.data ? normalizeInventoryItem(result.data) : null,
    error: null,
  };
}

export async function bulkInsertInventoryItems(
  supabase: SupabaseClient,
  collectionId: string,
  rows: Omit<InventoryItemInput, "collection_id">[],
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };
  const validRows = rows.filter((row) => row.name.trim());
  if (!validRows.length) return { data: [] as InventoryItem[], error: null };
  const result = await supabase
    .from("inventory_items")
    .insert(
      validRows.map((row) => {
        const quantityFields = inventoryPayloadFromInput({
          ...row,
          collection_id: collectionId,
        });
        return {
          ...row,
          ...quantityFields,
          collection_id: collectionId,
          user_id: user.id,
          name: row.name.trim(),
          status: row.status === "wishlist" ? "wishlist" : "owned",
          tags: row.tags.map((tag) => tag.trim()).filter(Boolean),
          notes: row.notes?.trim() || null,
          purchase_date: normalizeInventoryPurchaseDate(row.purchase_date ?? null),
        };
      }),
    )
    .select(ITEM_SELECT)
    .returns<InventoryItem[]>();
  if (result.error) {
    logSupabaseError("bulkInsertInventoryItems", result.error);
    return { data: null, error: result.error };
  }
  return {
    data: (result.data ?? []).map((row) => normalizeInventoryItem(row)),
    error: null,
  };
}

export async function deleteInventoryItem(supabase: SupabaseClient, id: string) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { error: authError(userError) };
  const result = await supabase
    .from("inventory_items")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (result.error) logSupabaseError("deleteInventoryItem", result.error);
  return { error: result.error };
}
