import type { SupabaseClient } from "@supabase/supabase-js";

import {
  DEFAULT_REFLECTION_PROMPTS,
  type HighlightReflectionPrompt,
} from "@/lib/highlights/constants";

import { logSupabaseError } from "../errors";
import { requireAuthUser } from "../require-auth-user";
import type {
  HighlightsEditionSnapshot,
  HighlightsListSnapshot,
  LifeHighlightEditionRow,
  LifeHighlightItemRow,
  LifeReleaseKeepItemRow,
  LifeReleaseKeepKind,
} from "../types/highlights";

const EDITION_SELECT =
  "id, user_id, edition_kind, edition_number, year, month, title, mood_headline, hero_photo_url, hero_note, reflection_prompts, is_sealed, created_at, updated_at";
const ITEM_SELECT =
  "id, user_id, edition_id, title, moment_date, story, photo_url, tags, sort_order, created_at, updated_at";
const RELEASE_KEEP_SELECT =
  "id, user_id, edition_id, kind, body, sort_order, created_at, updated_at";

function trimOrNull(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t || null;
}

function normalizePrompts(raw: unknown): HighlightReflectionPrompt[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_REFLECTION_PROMPTS.map((p) => ({ ...p }));
  }
  return raw
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
    .map((row) => ({
      id: typeof row.id === "string" ? row.id : crypto.randomUUID(),
      prompt: typeof row.prompt === "string" ? row.prompt : "",
      answer: typeof row.answer === "string" ? row.answer : "",
    }))
    .filter((row) => row.prompt.trim());
}

function normalizeEdition(row: Record<string, unknown>): LifeHighlightEditionRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    edition_kind: row.edition_kind as LifeHighlightEditionRow["edition_kind"],
    edition_number: Number(row.edition_number) || 1,
    year: Number(row.year),
    month: row.month == null ? null : Number(row.month),
    title: String(row.title ?? "").trim(),
    mood_headline: trimOrNull(row.mood_headline as string | null),
    hero_photo_url: trimOrNull(row.hero_photo_url as string | null),
    hero_note: trimOrNull(row.hero_note as string | null),
    reflection_prompts: normalizePrompts(row.reflection_prompts),
    is_sealed: Boolean(row.is_sealed),
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

function normalizeItem(row: Record<string, unknown>): LifeHighlightItemRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    edition_id: row.edition_id as string,
    title: String(row.title ?? "").trim(),
    moment_date: trimOrNull(row.moment_date as string | null),
    story: typeof row.story === "string" ? row.story : "",
    photo_url: trimOrNull(row.photo_url as string | null),
    tags: Array.isArray(row.tags)
      ? row.tags.filter((tag): tag is string => typeof tag === "string")
      : [],
    sort_order: Number(row.sort_order) || 0,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

function normalizeReleaseKeep(row: Record<string, unknown>): LifeReleaseKeepItemRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    edition_id: row.edition_id as string,
    kind: row.kind as LifeReleaseKeepKind,
    body: String(row.body ?? "").trim(),
    sort_order: Number(row.sort_order) || 0,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

function editionSortKey(edition: LifeHighlightEditionRow) {
  if (edition.edition_kind === "year_in_review") {
    return edition.year * 100 + 0;
  }
  return edition.year * 100 + (edition.month ?? 0);
}

export function formatEditionLabel(edition: LifeHighlightEditionRow) {
  if (edition.edition_kind === "year_in_review") {
    return `${edition.year} — Year in Review`;
  }
  const monthName = new Intl.DateTimeFormat("en-US", { month: "long" }).format(
    new Date(edition.year, (edition.month ?? 1) - 1, 1),
  );
  return `${monthName} ${edition.year}`;
}

export async function ensureDefaultHighlightEdition(
  supabase: SupabaseClient,
  defaultYear = 2026,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data: existing, error: fetchError } = await supabase
    .from("life_highlight_editions")
    .select("id")
    .eq("user_id", user.id)
    .eq("edition_kind", "year_in_review")
    .eq("year", defaultYear)
    .maybeSingle();

  if (fetchError) {
    logSupabaseError("ensureDefaultHighlightEdition fetch", fetchError);
    return { data: null, error: fetchError };
  }
  if (existing?.id) {
    return { data: existing.id as string, error: null };
  }

  const { data, error } = await supabase
    .from("life_highlight_editions")
    .insert({
      user_id: user.id,
      edition_kind: "year_in_review",
      edition_number: 1,
      year: defaultYear,
      month: null,
      title: `${defaultYear} — Year in Review`,
      reflection_prompts: DEFAULT_REFLECTION_PROMPTS.map((p) => ({ ...p })),
    })
    .select("id")
    .single();

  if (error) {
    logSupabaseError("ensureDefaultHighlightEdition insert", error);
    return { data: null, error };
  }
  return { data: data.id as string, error: null };
}

export async function fetchHighlightsListSnapshot(
  supabase: SupabaseClient,
  activeEditionId?: string | null,
) {
  const ensured = await ensureDefaultHighlightEdition(supabase);
  if (ensured.error) return { data: null, error: ensured.error };

  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("life_highlight_editions")
    .select(EDITION_SELECT)
    .eq("user_id", user.id)
    .order("year", { ascending: false })
    .order("month", { ascending: false, nullsFirst: true });

  if (error) {
    logSupabaseError("fetchHighlightsListSnapshot", error);
    return { data: null, error };
  }

  const editions = (data ?? [])
    .map((row) => normalizeEdition(row as Record<string, unknown>))
    .sort((a, b) => editionSortKey(b) - editionSortKey(a));

  const resolvedActive =
    activeEditionId && editions.some((e) => e.id === activeEditionId)
      ? activeEditionId
      : editions[0]?.id ?? ensured.data;

  const snapshot: HighlightsListSnapshot = {
    editions,
    activeEditionId: resolvedActive,
  };
  return { data: snapshot, error: null };
}

export async function fetchHighlightsEditionSnapshot(
  supabase: SupabaseClient,
  editionId: string,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const editionResult = await supabase
    .from("life_highlight_editions")
    .select(EDITION_SELECT)
    .eq("id", editionId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (editionResult.error) {
    logSupabaseError("fetchHighlightsEditionSnapshot edition", editionResult.error);
    return { data: null, error: editionResult.error };
  }
  if (!editionResult.data) {
    return { data: null, error: { message: "Edition not found." } };
  }

  const [itemsResult, releaseKeepResult] = await Promise.all([
    supabase
      .from("life_highlight_items")
      .select(ITEM_SELECT)
      .eq("user_id", user.id)
      .eq("edition_id", editionId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("life_release_keep_items")
      .select(RELEASE_KEEP_SELECT)
      .eq("user_id", user.id)
      .eq("edition_id", editionId)
      .order("kind", { ascending: true })
      .order("sort_order", { ascending: true }),
  ]);

  if (itemsResult.error) {
    logSupabaseError("fetchHighlightsEditionSnapshot items", itemsResult.error);
    return { data: null, error: itemsResult.error };
  }
  if (releaseKeepResult.error) {
    logSupabaseError("fetchHighlightsEditionSnapshot releaseKeep", releaseKeepResult.error);
    return { data: null, error: releaseKeepResult.error };
  }

  const snapshot: HighlightsEditionSnapshot = {
    edition: normalizeEdition(editionResult.data as Record<string, unknown>),
    items: (itemsResult.data ?? []).map((row) =>
      normalizeItem(row as Record<string, unknown>),
    ),
    releaseKeep: (releaseKeepResult.data ?? []).map((row) =>
      normalizeReleaseKeep(row as Record<string, unknown>),
    ),
  };
  return { data: snapshot, error: null };
}

export async function createMonthHighlightEdition(
  supabase: SupabaseClient,
  year: number,
  month: number,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const monthName = new Intl.DateTimeFormat("en-US", { month: "long" }).format(
    new Date(year, month - 1, 1),
  );
  const { count } = await supabase
    .from("life_highlight_editions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  const editionNumber = (count ?? 0) + 1;

  const { data, error } = await supabase
    .from("life_highlight_editions")
    .insert({
      user_id: user.id,
      edition_kind: "month",
      edition_number: editionNumber,
      year,
      month,
      title: `${monthName} ${year}`,
      reflection_prompts: DEFAULT_REFLECTION_PROMPTS.map((p) => ({ ...p })),
    })
    .select(EDITION_SELECT)
    .single();

  if (error) {
    logSupabaseError("createMonthHighlightEdition", error);
    return { data: null, error };
  }
  return {
    data: normalizeEdition(data as Record<string, unknown>),
    error: null,
  };
}

export async function updateLifeHighlightEdition(
  supabase: SupabaseClient,
  editionId: string,
  patch: {
    mood_headline?: string | null;
    hero_photo_url?: string | null;
    hero_note?: string | null;
    reflection_prompts?: HighlightReflectionPrompt[];
    is_sealed?: boolean;
    title?: string;
  },
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.mood_headline !== undefined) {
    payload.mood_headline = trimOrNull(patch.mood_headline);
  }
  if (patch.hero_photo_url !== undefined) {
    payload.hero_photo_url = trimOrNull(patch.hero_photo_url);
  }
  if (patch.hero_note !== undefined) {
    payload.hero_note = trimOrNull(patch.hero_note);
  }
  if (patch.reflection_prompts !== undefined) {
    payload.reflection_prompts = patch.reflection_prompts;
  }
  if (patch.is_sealed !== undefined) payload.is_sealed = patch.is_sealed;
  if (patch.title !== undefined) {
    const title = patch.title.trim();
    if (!title) return { data: null, error: { message: "Title cannot be empty." } };
    payload.title = title;
  }

  const { data, error } = await supabase
    .from("life_highlight_editions")
    .update(payload)
    .eq("id", editionId)
    .eq("user_id", user.id)
    .select(EDITION_SELECT)
    .single();

  if (error) {
    logSupabaseError("updateLifeHighlightEdition", error);
    return { data: null, error };
  }
  return { data: normalizeEdition(data as Record<string, unknown>), error: null };
}

export async function createLifeHighlightItem(
  supabase: SupabaseClient,
  editionId: string,
  input: {
    title: string;
    moment_date?: string | null;
    story?: string;
    photo_url?: string | null;
    tags?: string[];
  },
) {
  const title = input.title.trim();
  if (!title) return { data: null, error: { message: "Add a title for this highlight." } };
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("life_highlight_items")
    .insert({
      user_id: user.id,
      edition_id: editionId,
      title,
      moment_date: trimOrNull(input.moment_date),
      story: input.story?.trim() ?? "",
      photo_url: trimOrNull(input.photo_url),
      tags: input.tags ?? [],
    })
    .select(ITEM_SELECT)
    .single();

  if (error) {
    logSupabaseError("createLifeHighlightItem", error);
    return { data: null, error };
  }
  return { data: normalizeItem(data as Record<string, unknown>), error: null };
}

export async function updateLifeHighlightItem(
  supabase: SupabaseClient,
  itemId: string,
  patch: {
    title?: string;
    moment_date?: string | null;
    story?: string;
    photo_url?: string | null;
    tags?: string[];
  },
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.title !== undefined) {
    const title = patch.title.trim();
    if (!title) return { data: null, error: { message: "Title cannot be empty." } };
    payload.title = title;
  }
  if (patch.moment_date !== undefined) payload.moment_date = trimOrNull(patch.moment_date);
  if (patch.story !== undefined) payload.story = patch.story;
  if (patch.photo_url !== undefined) payload.photo_url = trimOrNull(patch.photo_url);
  if (patch.tags !== undefined) payload.tags = patch.tags;

  const { data, error } = await supabase
    .from("life_highlight_items")
    .update(payload)
    .eq("id", itemId)
    .eq("user_id", user.id)
    .select(ITEM_SELECT)
    .single();

  if (error) {
    logSupabaseError("updateLifeHighlightItem", error);
    return { data: null, error };
  }
  return { data: normalizeItem(data as Record<string, unknown>), error: null };
}

export async function deleteLifeHighlightItem(supabase: SupabaseClient, itemId: string) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };

  const { error } = await supabase
    .from("life_highlight_items")
    .delete()
    .eq("id", itemId)
    .eq("user_id", user.id);
  if (error) logSupabaseError("deleteLifeHighlightItem", error);
  return { error };
}

export async function createLifeReleaseKeepItem(
  supabase: SupabaseClient,
  editionId: string,
  kind: LifeReleaseKeepKind,
  body: string,
) {
  const trimmed = body.trim();
  if (!trimmed) return { data: null, error: { message: "Write a short line first." } };
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("life_release_keep_items")
    .insert({
      user_id: user.id,
      edition_id: editionId,
      kind,
      body: trimmed,
    })
    .select(RELEASE_KEEP_SELECT)
    .single();

  if (error) {
    logSupabaseError("createLifeReleaseKeepItem", error);
    return { data: null, error };
  }
  return { data: normalizeReleaseKeep(data as Record<string, unknown>), error: null };
}

export async function updateLifeReleaseKeepItem(
  supabase: SupabaseClient,
  itemId: string,
  body: string,
) {
  const trimmed = body.trim();
  if (!trimmed) return { data: null, error: { message: "Line cannot be empty." } };
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("life_release_keep_items")
    .update({ body: trimmed, updated_at: new Date().toISOString() })
    .eq("id", itemId)
    .eq("user_id", user.id)
    .select(RELEASE_KEEP_SELECT)
    .single();

  if (error) {
    logSupabaseError("updateLifeReleaseKeepItem", error);
    return { data: null, error };
  }
  return { data: normalizeReleaseKeep(data as Record<string, unknown>), error: null };
}

export async function deleteLifeReleaseKeepItem(supabase: SupabaseClient, itemId: string) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };

  const { error } = await supabase
    .from("life_release_keep_items")
    .delete()
    .eq("id", itemId)
    .eq("user_id", user.id);
  if (error) logSupabaseError("deleteLifeReleaseKeepItem", error);
  return { error };
}