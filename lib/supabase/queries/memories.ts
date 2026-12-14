import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { MEMORY_TAG_COLORS, type MemoryTagColor } from "@/lib/memories/tag-colors";

import { logSupabaseError } from "../errors";
import { requireAuthUser } from "../require-auth-user";
import type {
  LifeMemoryRow,
  LifeMemoryTagRow,
  MemoriesSnapshot,
  UpsertLifeMemoryInput,
} from "../types/memories";

const MEMORY_SELECT =
  "id, user_id, title, era_label, memory_date, story, photo_url, is_favorite, tags, created_at, updated_at";

const TAG_SELECT = "id, user_id, name, color_token, created_at, updated_at";

function trimOrNull(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t || null;
}

function normalizeColorToken(raw: string): MemoryTagColor {
  return MEMORY_TAG_COLORS.includes(raw as MemoryTagColor)
    ? (raw as MemoryTagColor)
    : "stone";
}

function normalizeMemory(row: Record<string, unknown>): LifeMemoryRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    title: String(row.title ?? "").trim(),
    era_label: trimOrNull(row.era_label as string | null),
    memory_date: trimOrNull(row.memory_date as string | null),
    story: trimOrNull(row.story as string | null),
    photo_url: trimOrNull(row.photo_url as string | null),
    is_favorite: Boolean(row.is_favorite),
    tags: Array.isArray(row.tags)
      ? row.tags.filter((tag): tag is string => typeof tag === "string")
      : [],
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

function normalizeTag(row: Record<string, unknown>): LifeMemoryTagRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    name: String(row.name ?? "").trim(),
    color_token: normalizeColorToken(String(row.color_token ?? "stone")),
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

export async function fetchMemoriesSnapshot(supabase: SupabaseClient) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) {
    return { data: null, error: authError };
  }

  const [memoriesResult, tagsResult] = await Promise.all([
    supabase
      .from("life_memories")
      .select(MEMORY_SELECT)
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false }),
    supabase
      .from("life_memory_tags")
      .select(TAG_SELECT)
      .eq("user_id", user.id)
      .order("name", { ascending: true }),
  ]);

  if (memoriesResult.error) {
    logSupabaseError("fetchMemoriesSnapshot memories", memoriesResult.error);
    return { data: null, error: memoriesResult.error };
  }
  if (tagsResult.error) {
    logSupabaseError("fetchMemoriesSnapshot tags", tagsResult.error);
    return { data: null, error: tagsResult.error };
  }

  const snapshot: MemoriesSnapshot = {
    memories: (memoriesResult.data ?? []).map((row) =>
      normalizeMemory(row as Record<string, unknown>),
    ),
    tags: (tagsResult.data ?? []).map((row) =>
      normalizeTag(row as Record<string, unknown>),
    ),
  };

  return { data: snapshot, error: null };
}

export async function upsertLifeMemory(
  supabase: SupabaseClient,
  input: UpsertLifeMemoryInput,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) {
    return { data: null, error: authError };
  }

  const title = input.title.trim();
  if (!title) {
    return {
      data: null,
      error: { message: "Title is required.", code: "validation_error" } as PostgrestError,
    };
  }

  const payload = {
    user_id: user.id,
    title,
    era_label: trimOrNull(input.era_label),
    memory_date: trimOrNull(input.memory_date),
    story: trimOrNull(input.story),
    photo_url: trimOrNull(input.photo_url),
    is_favorite: Boolean(input.is_favorite),
    tags: (input.tags ?? []).map((tag) => tag.trim()).filter(Boolean),
    updated_at: new Date().toISOString(),
  };

  const query = input.id
    ? supabase
        .from("life_memories")
        .update(payload)
        .eq("id", input.id)
        .eq("user_id", user.id)
        .select(MEMORY_SELECT)
        .single()
    : supabase
        .from("life_memories")
        .insert(payload)
        .select(MEMORY_SELECT)
        .single();

  const { data, error } = await query;
  if (error) {
    logSupabaseError("upsertLifeMemory", error);
    return { data: null, error };
  }

  return { data: normalizeMemory(data as Record<string, unknown>), error: null };
}

export async function deleteLifeMemory(supabase: SupabaseClient, id: string) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) {
    return { error: authError };
  }

  const { error } = await supabase
    .from("life_memories")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) logSupabaseError("deleteLifeMemory", error);
  return { error };
}

export async function createLifeMemoryTag(
  supabase: SupabaseClient,
  name: string,
  colorToken: MemoryTagColor,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) {
    return { data: null, error: authError };
  }

  const trimmed = name.trim();
  if (!trimmed) {
    return {
      data: null,
      error: { message: "Tag name is required.", code: "validation_error" } as PostgrestError,
    };
  }

  const { data, error } = await supabase
    .from("life_memory_tags")
    .insert({
      user_id: user.id,
      name: trimmed,
      color_token: normalizeColorToken(colorToken),
      updated_at: new Date().toISOString(),
    })
    .select(TAG_SELECT)
    .single();

  if (error) {
    logSupabaseError("createLifeMemoryTag", error);
    return { data: null, error };
  }

  return { data: normalizeTag(data as Record<string, unknown>), error: null };
}

export async function updateLifeMemoryTag(
  supabase: SupabaseClient,
  tagId: string,
  patch: { name?: string; color_token?: MemoryTagColor },
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) {
    return { data: null, error: authError };
  }

  const { data: existing, error: readError } = await supabase
    .from("life_memory_tags")
    .select(TAG_SELECT)
    .eq("id", tagId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (readError || !existing) {
    if (readError) logSupabaseError("updateLifeMemoryTag read", readError);
    return {
      data: null,
      error: readError ?? ({ message: "Tag not found." } as PostgrestError),
    };
  }

  const prev = normalizeTag(existing as Record<string, unknown>);
  const nextName = patch.name !== undefined ? patch.name.trim() : prev.name;
  if (!nextName) {
    return {
      data: null,
      error: { message: "Tag name is required.", code: "validation_error" } as PostgrestError,
    };
  }

  const nextColor =
    patch.color_token !== undefined
      ? normalizeColorToken(patch.color_token)
      : prev.color_token;

  const { data, error } = await supabase
    .from("life_memory_tags")
    .update({
      name: nextName,
      color_token: nextColor,
      updated_at: new Date().toISOString(),
    })
    .eq("id", tagId)
    .eq("user_id", user.id)
    .select(TAG_SELECT)
    .single();

  if (error) {
    logSupabaseError("updateLifeMemoryTag", error);
    return { data: null, error };
  }

  if (prev.name !== nextName) {
    const { data: memories } = await supabase
      .from("life_memories")
      .select("id, tags")
      .eq("user_id", user.id)
      .contains("tags", [prev.name]);

    if (memories?.length) {
      await Promise.all(
        memories.map((memory) => {
          const tags = (memory.tags as string[]).map((tag) =>
            tag === prev.name ? nextName : tag,
          );
          return supabase
            .from("life_memories")
            .update({ tags, updated_at: new Date().toISOString() })
            .eq("id", memory.id)
            .eq("user_id", user.id);
        }),
      );
    }
  }

  return { data: normalizeTag(data as Record<string, unknown>), error: null };
}

export async function deleteLifeMemoryTag(supabase: SupabaseClient, tagId: string) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) {
    return { error: authError };
  }

  const { data: tagRow } = await supabase
    .from("life_memory_tags")
    .select("name")
    .eq("id", tagId)
    .eq("user_id", user.id)
    .maybeSingle();

  const tagName = tagRow?.name as string | undefined;

  const { error } = await supabase
    .from("life_memory_tags")
    .delete()
    .eq("id", tagId)
    .eq("user_id", user.id);

  if (error) {
    logSupabaseError("deleteLifeMemoryTag", error);
    return { error };
  }

  if (tagName) {
    const { data: memories } = await supabase
      .from("life_memories")
      .select("id, tags")
      .eq("user_id", user.id)
      .contains("tags", [tagName]);

    if (memories?.length) {
      await Promise.all(
        memories.map((memory) => {
          const tags = (memory.tags as string[]).filter((tag) => tag !== tagName);
          return supabase
            .from("life_memories")
            .update({ tags, updated_at: new Date().toISOString() })
            .eq("id", memory.id)
            .eq("user_id", user.id);
        }),
      );
    }
  }

  return { error: null };
}