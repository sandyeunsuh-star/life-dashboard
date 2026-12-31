import type { SupabaseClient } from "@supabase/supabase-js";

import { groupMicroPostsIntoThreads } from "@/lib/feed/thread-grouping";
import { logSupabaseError } from "../errors";
import { requireAuthUser } from "../require-auth-user";
import type { LifeFeedSnapshot, LifeMicroPostRow } from "../types/feed";

const SELECT =
  "id, user_id, parent_id, body, photo_url, is_pinned, created_at, updated_at";

function normalize(row: Record<string, unknown>): LifeMicroPostRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    parent_id: (row.parent_id as string | null) ?? null,
    body: typeof row.body === "string" ? row.body : "",
    photo_url: (row.photo_url as string | null) ?? null,
    is_pinned: Boolean(row.is_pinned),
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

export async function fetchLifeFeedSnapshot(supabase: SupabaseClient) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("life_micro_posts")
    .select(SELECT)
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  if (error) {
    logSupabaseError("fetchLifeFeedSnapshot", error);
    return { data: null, error };
  }

  const posts = (data ?? []).map((row) =>
    normalize(row as Record<string, unknown>),
  );
  const snapshot: LifeFeedSnapshot = {
    threads: groupMicroPostsIntoThreads(posts),
  };
  return { data: snapshot, error: null };
}

export async function createLifeMicroPost(
  supabase: SupabaseClient,
  input: {
    body: string;
    parent_id?: string | null;
    photo_url?: string | null;
  },
) {
  const body = input.body.trim();
  if (!body && !input.photo_url) {
    return { data: null, error: { message: "Write something or add a photo." } };
  }

  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  if (input.parent_id) {
    const { data: parent, error: parentError } = await supabase
      .from("life_micro_posts")
      .select("id")
      .eq("id", input.parent_id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (parentError) {
      logSupabaseError("createLifeMicroPost parent", parentError);
      return { data: null, error: parentError };
    }
    if (!parent) {
      return { data: null, error: { message: "Could not find that thread." } };
    }
  }

  const { data, error } = await supabase
    .from("life_micro_posts")
    .insert({
      user_id: user.id,
      parent_id: input.parent_id ?? null,
      body,
      photo_url: input.photo_url ?? null,
    })
    .select(SELECT)
    .single();

  if (error) {
    logSupabaseError("createLifeMicroPost", error);
    return { data: null, error };
  }
  return { data: normalize(data as Record<string, unknown>), error: null };
}

export async function updateLifeMicroPost(
  supabase: SupabaseClient,
  id: string,
  patch: {
    body?: string;
    photo_url?: string | null;
    is_pinned?: boolean;
  },
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.body !== undefined) payload.body = patch.body.trim();
  if (patch.photo_url !== undefined) payload.photo_url = patch.photo_url;
  if (patch.is_pinned !== undefined) payload.is_pinned = patch.is_pinned;

  const { data, error } = await supabase
    .from("life_micro_posts")
    .update(payload)
    .eq("id", id)
    .eq("user_id", user.id)
    .select(SELECT)
    .single();

  if (error) {
    logSupabaseError("updateLifeMicroPost", error);
    return { data: null, error };
  }
  return { data: normalize(data as Record<string, unknown>), error: null };
}

export async function deleteLifeMicroPost(supabase: SupabaseClient, id: string) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };

  const { error } = await supabase
    .from("life_micro_posts")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) logSupabaseError("deleteLifeMicroPost", error);
  return { error };
}