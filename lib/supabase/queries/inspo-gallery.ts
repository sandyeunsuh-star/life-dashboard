import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "@/lib/supabase/errors";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import type { InspoItem, InspoItemInput } from "@/lib/supabase/types/inspo-gallery";

const SELECT =
  "id, user_id, title, image_url, image_path, content_hash, tags, notes, source_url, is_archived, promoted_wip_id, created_at, updated_at";

function authError(error: Error | null): PostgrestError | null {
  return error
    ? ({ message: error.message, code: error.name } as PostgrestError)
    : null;
}

function report(action: string, error: PostgrestError) {
  logSupabaseError(action, error);
  return { data: null, error };
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(
    value
      .filter((entry): entry is string => typeof entry === "string")
      .map((entry) => entry.trim())
      .filter(Boolean),
  )];
}

function normalizeInspoItem(row: Record<string, unknown>): InspoItem {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    title: String(row.title ?? ""),
    image_url: String(row.image_url ?? ""),
    image_path: String(row.image_path ?? ""),
    content_hash: typeof row.content_hash === "string" ? row.content_hash : null,
    tags: stringList(row.tags),
    notes: typeof row.notes === "string" ? row.notes : null,
    source_url: typeof row.source_url === "string" ? row.source_url : null,
    is_archived: Boolean(row.is_archived),
    promoted_wip_id:
      typeof row.promoted_wip_id === "string" ? row.promoted_wip_id : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function normalizeInput(input: InspoItemInput): InspoItemInput {
  return {
    title: input.title.trim(),
    image_url: input.image_url.trim(),
    image_path: input.image_path.trim(),
    content_hash: input.content_hash?.trim().toLowerCase() || null,
    tags: stringList(input.tags),
    notes: input.notes?.trim() || null,
    source_url: input.source_url?.trim() || null,
  };
}

export async function listInspoItems(supabase: SupabaseClient) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const { data, error } = await supabase
    .from("inspo_items")
    .select(SELECT)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  if (error) return report("listInspoItems", error);
  return {
    data: (data ?? []).map((row) =>
      normalizeInspoItem(row as Record<string, unknown>),
    ),
    error: null,
  };
}

export async function createInspoItems(
  supabase: SupabaseClient,
  inputs: InspoItemInput[],
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };
  if (!inputs.length || inputs.length > 20) {
    return {
      data: null,
      error: {
        message: "Choose between 1 and 20 screenshots.",
        code: "validation_error",
      } as PostgrestError,
    };
  }
  const records = inputs.map(normalizeInput);
  if (records.some((item) => !item.title || !item.image_url || !item.image_path)) {
    return {
      data: null,
      error: {
        message: "Every screenshot must have a title and uploaded image.",
        code: "validation_error",
      } as PostgrestError,
    };
  }
  const { data, error } = await supabase
    .from("inspo_items")
    .insert(records.map((record) => ({ ...record, user_id: user.id })))
    .select(SELECT);
  if (error) return report("createInspoItems", error);
  return {
    data: (data ?? []).map((row) =>
      normalizeInspoItem(row as Record<string, unknown>),
    ),
    error: null,
  };
}

export async function findExistingInspoHashes(
  supabase: SupabaseClient,
  hashes: string[],
): Promise<Set<string>> {
  if (!hashes.length) return new Set();

  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) {
    const error = userError ?? new Error("Authentication required.");
    const normalizedError = authError(error);
    if (normalizedError) logSupabaseError("findExistingInspoHashes", normalizedError);
    throw error;
  }

  const { data, error } = await supabase
    .from("inspo_items")
    .select("content_hash")
    .eq("user_id", user.id)
    .in("content_hash", [...new Set(hashes)]);
  if (error) {
    logSupabaseError("findExistingInspoHashes", error);
    throw error;
  }
  return new Set(
    (data ?? []).flatMap((row) =>
      typeof row.content_hash === "string" ? [row.content_hash] : [],
    ),
  );
}

export async function updateInspoItem(
  supabase: SupabaseClient,
  id: string,
  patch: Partial<Pick<InspoItem, "title" | "tags" | "notes" | "source_url" | "is_archived">>,
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };
  const payload = {
    ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
    ...(patch.tags !== undefined ? { tags: stringList(patch.tags) } : {}),
    ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
    ...(patch.source_url !== undefined
      ? { source_url: patch.source_url?.trim() || null }
      : {}),
    ...(patch.is_archived !== undefined ? { is_archived: patch.is_archived } : {}),
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from("inspo_items")
    .update(payload)
    .eq("id", id)
    .eq("user_id", user.id)
    .select(SELECT)
    .single();
  if (error) return report("updateInspoItem", error);
  return {
    data: normalizeInspoItem(data as Record<string, unknown>),
    error: null,
  };
}

export async function updateInspoItemsArchive(
  supabase: SupabaseClient,
  ids: string[],
  isArchived: boolean,
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { error: authError(userError) };
  if (!ids.length) return { error: null };
  const { error } = await supabase
    .from("inspo_items")
    .update({ is_archived: isArchived, updated_at: new Date().toISOString() })
    .in("id", ids)
    .eq("user_id", user.id);
  if (error) return report("updateInspoItemsArchive", error);
  return { error: null };
}

export async function updateInspoItemsTags(
  supabase: SupabaseClient,
  ids: string[],
  addTags: string[] = [],
  removeTags: string[] = [],
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { error: authError(userError) };
  if (!ids.length || (!addTags.length && !removeTags.length)) {
    return { error: null };
  }
  const { error } = await supabase.rpc("update_inspo_item_tags", {
    p_inspo_ids: [...new Set(ids)],
    p_add_tags: stringList(addTags),
    p_remove_tags: stringList(removeTags),
  });
  if (error) return report("updateInspoItemsTags", error);
  return { error: null };
}

export async function deleteInspoItem(supabase: SupabaseClient, id: string) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { error: authError(userError) };
  const { error } = await supabase
    .from("inspo_items")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return report("deleteInspoItem", error);
  return { error: null };
}

export async function deleteInspoItems(supabase: SupabaseClient, ids: string[]) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { error: authError(userError) };
  if (!ids.length) return { error: null };
  const { error } = await supabase
    .from("inspo_items")
    .delete()
    .in("id", [...new Set(ids)])
    .eq("user_id", user.id);
  if (error) return report("deleteInspoItems", error);
  return { error: null };
}

export async function promoteInspoItemsToWip(
  supabase: SupabaseClient,
  input: {
    ids: string[];
    title: string;
    category: string;
    status: "active" | "idea";
  },
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };
  if (!input.title.trim() || !input.category.trim() || !input.ids.length) {
    return {
      data: null,
      error: {
        message: "Choose screenshots and enter a project title and category.",
        code: "validation_error",
      } as PostgrestError,
    };
  }
  const { data: projectId, error } = await supabase.rpc(
    "promote_inspo_to_wip",
    {
      p_inspo_ids: input.ids,
      p_title: input.title.trim(),
      p_category: input.category.trim(),
      p_status: input.status,
    },
  );
  if (error) return report("promoteInspoItemsToWip", error);
  if (typeof projectId !== "string") {
    return {
      data: null,
      error: {
        message: "WIP project was not returned after promotion.",
        code: "not_found",
      } as PostgrestError,
    };
  }
  const { data, error: fetchError } = await supabase
    .from("wip_projects")
    .select("id")
    .eq("id", projectId)
    .eq("user_id", user.id)
    .single();
  if (fetchError) return report("promoteInspoItemsToWip fetch", fetchError);
  return { data: { id: String(data.id) }, error: null };
}
