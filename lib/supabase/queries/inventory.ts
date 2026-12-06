import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "@/lib/supabase/errors";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import type {
  InventoryCollection,
  InventoryCollectionInput,
  InventoryItem,
  InventoryItemInput,
} from "@/lib/supabase/types/inventory";

const COLLECTION_SELECT =
  "id, user_id, title, description, icon, cover_image_url, custom_field_defs, created_at, updated_at";
const ITEM_SELECT =
  "id, user_id, collection_id, name, status, image_url, tags, notes, custom_fields, created_at, updated_at";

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
      collections: collectionsResult.data ?? [],
      items: itemsResult.data ?? [],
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
    description: input.description?.trim() || null,
    icon: input.icon?.trim() || null,
    cover_image_url: input.cover_image_url?.trim() || null,
    custom_field_defs: input.custom_field_defs,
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
  return { data: result.data, error: null };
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
  const payload = {
    user_id: user.id,
    collection_id: input.collection_id,
    name: input.name.trim(),
    status: input.status,
    image_url: input.image_url?.trim() || null,
    tags: input.tags.map((tag) => tag.trim()).filter(Boolean),
    notes: input.notes?.trim() || null,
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
  return { data: result.data, error: null };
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
      validRows.map((row) => ({
        ...row,
        collection_id: collectionId,
        user_id: user.id,
        name: row.name.trim(),
        tags: row.tags.map((tag) => tag.trim()).filter(Boolean),
      })),
    )
    .select(ITEM_SELECT)
    .returns<InventoryItem[]>();
  if (result.error) {
    logSupabaseError("bulkInsertInventoryItems", result.error);
    return { data: null, error: result.error };
  }
  return { data: result.data ?? [], error: null };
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
