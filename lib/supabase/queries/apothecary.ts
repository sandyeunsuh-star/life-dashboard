import type {
  AuthError,
  PostgrestError,
  SupabaseClient,
} from "@supabase/supabase-js";

import { createdAtLocalNoonIso, todayLocalDateIso } from "@/lib/tidy/backdate-dates";
import { tidyPointLogPayload } from "@/lib/supabase/tidy-point-log";
import { logSupabaseError } from "@/lib/supabase/errors";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import type {
  ApothecaryBlendOil,
  ApothecaryBlendRow,
  ApothecaryBulkUpdatePatch,
  ApothecaryCsvImportRow,
  ApothecaryDiffuseLog,
  ApothecaryOilInput,
  ApothecaryOilDiffuseStats,
  ApothecaryOilRow,
  ApothecarySnapshot,
} from "@/lib/supabase/types/apothecary";

const OIL_SELECT =
  "id, user_id, name, brand, status, ownership_status, note_tier, sets, set_name, moods, mood, scent_types, scent_type, bottle_size, catalog_number, set_count, image_url, is_running_low, aroma_notes, created_at, updated_at";
const BLEND_SELECT =
  "id, user_id, title, recipe, is_active_diffuser, is_saved_formula, created_at, updated_at";
const DIFFUSE_LOG_SELECT =
  "id, user_id, blend_id, title, oil_ids, recipe, diffused_at";

function normalizeTextList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean))];
}

function normalizeOil(row: Record<string, unknown>): ApothecaryOilRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    name: row.name as string,
    brand: typeof row.brand === "string" ? row.brand : null,
    status: row.status as ApothecaryOilRow["status"],
    ownership_status: (row.ownership_status ?? row.status) as ApothecaryOilRow["ownership_status"],
    note_tier: row.note_tier as ApothecaryOilRow["note_tier"],
    sets: normalizeTextList(row.sets),
    set_name: typeof row.set_name === "string" ? row.set_name : null,
    moods: normalizeTextList(row.moods),
    mood: typeof row.mood === "string" ? row.mood : null,
    scent_types: normalizeTextList(row.scent_types),
    scent_type: typeof row.scent_type === "string" ? row.scent_type : null,
    bottle_size: typeof row.bottle_size === "string" ? row.bottle_size : null,
    catalog_number: typeof row.catalog_number === "string" ? row.catalog_number : null,
    set_count: typeof row.set_count === "number" ? row.set_count : null,
    image_url: typeof row.image_url === "string" ? row.image_url : null,
    is_running_low: Boolean(row.is_running_low),
    aroma_notes: typeof row.aroma_notes === "string" ? row.aroma_notes : null,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

function normalizeRecipe(value: unknown): ApothecaryBlendOil[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const item = entry as Record<string, unknown>;
    if (
      typeof item.oil_id !== "string" ||
      !item.oil_id.trim() ||
      typeof item.oil_name !== "string" ||
      !item.oil_name.trim() ||
      !["top", "middle", "base"].includes(String(item.note_tier).toLowerCase()) ||
      typeof item.drops !== "number" ||
      !Number.isInteger(item.drops) ||
      item.drops < 1 ||
      item.drops > 6
    ) {
      return [];
    }
    return [{
      oil_id: item.oil_id.trim(),
      oil_name: item.oil_name.trim(),
      note_tier: String(item.note_tier).toLowerCase() as ApothecaryBlendOil["note_tier"],
      drops: item.drops,
    }];
  });
}

function normalizeBlend(row: Record<string, unknown>): ApothecaryBlendRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    title: row.title as string,
    recipe: normalizeRecipe(row.recipe),
    is_active_diffuser: row.is_active_diffuser === true,
    is_saved_formula: row.is_saved_formula !== false,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

function normalizeDiffuseLog(row: Record<string, unknown>): ApothecaryDiffuseLog {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    blend_id: typeof row.blend_id === "string" ? row.blend_id : null,
    title: row.title as string,
    oil_ids: normalizeTextList(row.oil_ids),
    recipe: normalizeRecipe(row.recipe),
    diffused_at: row.diffused_at as string,
  };
}

async function fetchApothecaryDiffuseLogs(
  supabase: SupabaseClient,
  userId: string,
) {
  const rows: Record<string, unknown>[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("apothecary_diffuse_logs")
      .select(DIFFUSE_LOG_SELECT)
      .eq("user_id", userId)
      .order("diffused_at", { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (error) return { data: null, error };
    const page = (data ?? []) as Record<string, unknown>[];
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return { data: rows.map(normalizeDiffuseLog), error: null };
}

export async function fetchApothecarySnapshot(
  supabase: SupabaseClient,
): Promise<{
  data: ApothecarySnapshot | null;
  error: PostgrestError | AuthError | null;
}> {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const todayDate = todayLocalDateIso();
  const [oilsResult, blendsResult, ritualResult, diffuseLogsResult] = await Promise.all([
    supabase
      .from("apothecary_oils")
      .select(OIL_SELECT)
      .eq("user_id", user.id)
      .order("name", { ascending: true }),
    supabase
      .from("apothecary_blends")
      .select(BLEND_SELECT)
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false }),
    supabase
      .from("tidy_point_logs")
      .select("id")
      .eq("user_id", user.id)
      .eq("kind", "apothecary")
      .eq("apothecary_ritual_date", todayDate)
      .maybeSingle(),
    fetchApothecaryDiffuseLogs(supabase, user.id),
  ]);

  const error =
    oilsResult.error ??
    blendsResult.error ??
    ritualResult.error ??
    diffuseLogsResult.error;
  if (error) {
    logSupabaseError("fetchApothecarySnapshot", error);
    return { data: null, error };
  }

  const diffuseLogs = diffuseLogsResult.data ?? [];
  const oilDiffuseStats: Record<string, ApothecaryOilDiffuseStats> = {};
  const blendDiffuseCounts: Record<string, number> = {};
  for (const oil of oilsResult.data ?? []) {
    oilDiffuseStats[oil.id as string] = {
      diffuseCount: 0,
      lastDiffusedAt: null,
    };
  }
  for (const log of diffuseLogs) {
    if (log.blend_id) {
      blendDiffuseCounts[log.blend_id] =
        (blendDiffuseCounts[log.blend_id] ?? 0) + 1;
    }
    for (const oilId of new Set(log.oil_ids)) {
      const stats = oilDiffuseStats[oilId] ?? {
        diffuseCount: 0,
        lastDiffusedAt: null,
      };
      stats.diffuseCount += 1;
      if (
        !stats.lastDiffusedAt ||
        Date.parse(log.diffused_at) > Date.parse(stats.lastDiffusedAt)
      ) {
        stats.lastDiffusedAt = log.diffused_at;
      }
      oilDiffuseStats[oilId] = stats;
    }
  }

  return {
    data: {
      oils: (oilsResult.data ?? []).map((row) =>
        normalizeOil(row as Record<string, unknown>),
      ),
      blends: (blendsResult.data ?? []).map((row) =>
        normalizeBlend(row as Record<string, unknown>),
      ),
      oilDiffuseStats,
      blendDiffuseCounts,
      recentDiffuseLogs: diffuseLogs.slice(0, 10),
      ritualLoggedToday: Boolean(ritualResult.data),
      todayDate,
    },
    error: null,
  };
}

function normalizedOilInput(input: ApothecaryOilInput): ApothecaryOilInput {
  const sets = normalizeTextList(input.sets);
  const moods = normalizeTextList(input.moods);
  const scentTypes = normalizeTextList(input.scent_types);
  return {
    name: input.name.trim(),
    brand: input.brand?.trim() || null,
    status: input.status,
    ownership_status: input.status,
    note_tier: input.note_tier,
    sets,
    set_name: sets[0] ?? input.set_name?.trim() ?? null,
    moods,
    mood: moods[0] ?? input.mood?.trim() ?? null,
    scent_types: scentTypes,
    scent_type: scentTypes[0] ?? input.scent_type?.trim() ?? null,
    bottle_size: input.bottle_size?.trim() || null,
    catalog_number: input.catalog_number?.trim() || null,
    set_count:
      input.set_count != null && Number.isInteger(input.set_count)
        ? input.set_count
        : null,
    image_url: input.image_url?.trim() || null,
    is_running_low: input.status === "owned" && input.is_running_low,
    aroma_notes: input.aroma_notes?.trim() || null,
  };
}

function oilIdentity(name: string, brand: string | null) {
  return `${name.trim().toLocaleLowerCase()}\u0000${brand?.trim().toLocaleLowerCase() ?? ""}`;
}

export async function importApothecaryOils(
  supabase: SupabaseClient,
  rows: ApothecaryCsvImportRow[],
  updateExisting: boolean,
) {
  const normalized = rows.map((row) => normalizedOilInput(row));
  if (!normalized.length || normalized.some((row) => !row.name)) {
    return {
      data: null,
      error: { message: "No valid named oils were provided.", code: "validation_error" } as PostgrestError,
    };
  }
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const byIdentity = new Map<string, { id: string }>();
  if (updateExisting) {
    const { data: existing, error } = await supabase
      .from("apothecary_oils")
      .select("id, name, brand")
      .eq("user_id", user.id);
    if (error) {
      logSupabaseError("importApothecaryOils existing rows", error);
      return { data: null, error };
    }
    for (const row of existing ?? []) {
      const identity = oilIdentity(row.name as string, row.brand as string | null);
      if (!byIdentity.has(identity)) {
        byIdentity.set(identity, { id: row.id as string });
      }
    }
  }

  const payloadsByIdentity = new Map<string, Record<string, unknown>>();
  normalized.forEach((row) => {
    const identity = oilIdentity(row.name, row.brand);
    const existing = updateExisting ? byIdentity.get(identity) : undefined;
    payloadsByIdentity.set(`${existing?.id ?? identity}`, {
      ...row,
      user_id: user.id,
      ...(existing?.id ? { id: existing.id } : {}),
      updated_at: new Date().toISOString(),
    });
  });
  const payloads = [...payloadsByIdentity.values()];
  const { data, error } = await supabase
    .from("apothecary_oils")
    .upsert(payloads, { onConflict: "id" })
    .select(OIL_SELECT);
  if (error) {
    logSupabaseError("importApothecaryOils upsert", error);
    return { data: null, error };
  }
  return {
    data: (data ?? []).map((row) => normalizeOil(row as Record<string, unknown>)),
    error: null,
  };
}

function mergeTags(existing: string[], incoming: string[]) {
  const seen = new Set(existing.map((tag) => tag.toLocaleLowerCase()));
  return [
    ...existing,
    ...incoming
      .map((tag) => tag.trim())
      .filter((tag) => {
        const key = tag.toLocaleLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      }),
  ];
}

function updateTags(
  existing: string[],
  incoming: string[] | undefined,
  mode: "append" | "replace" | undefined,
) {
  if (!incoming?.length) return existing;
  return mode === "replace"
    ? normalizeTextList(incoming)
    : mergeTags(existing, incoming);
}

export async function bulkUpdateApothecaryOils(
  supabase: SupabaseClient,
  ids: string[],
  patch: ApothecaryBulkUpdatePatch,
) {
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  if (!uniqueIds.length) {
    return {
      data: null,
      error: { message: "Select at least one oil.", code: "validation_error" } as PostgrestError,
    };
  }
  const hasChanges =
    patch.status !== undefined ||
    patch.brand !== undefined ||
    patch.bottle_size !== undefined ||
    Boolean(
      patch.tagMode &&
      [patch.sets, patch.moods, patch.scent_types].some((tags) => tags?.length),
    );
  if (!hasChanges) {
    return {
      data: null,
      error: { message: "Choose at least one field to update.", code: "validation_error" } as PostgrestError,
    };
  }

  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data: selected, error: selectError } = await supabase
    .from("apothecary_oils")
    .select(OIL_SELECT)
    .eq("user_id", user.id)
    .in("id", uniqueIds);
  if (selectError) {
    logSupabaseError("bulkUpdateApothecaryOils select", selectError);
    return { data: null, error: selectError };
  }
  if ((selected ?? []).length !== uniqueIds.length) {
    return {
      data: null,
      error: { message: "Some selected oils could not be found.", code: "validation_error" } as PostgrestError,
    };
  }

  const payloads = (selected ?? []).map((row) => {
    const oil = normalizeOil(row as Record<string, unknown>);
    const sets = updateTags(oil.sets, patch.sets, patch.tagMode);
    const moods = updateTags(oil.moods, patch.moods, patch.tagMode);
    const scentTypes = updateTags(oil.scent_types, patch.scent_types, patch.tagMode);
    const status = patch.status ?? oil.status;
    return {
      id: oil.id,
      user_id: user.id,
      name: oil.name,
      brand:
        patch.brand === undefined
          ? oil.brand
          : patch.brand?.trim() || null,
      status,
      ownership_status: status,
      note_tier: oil.note_tier,
      sets,
      set_name: sets[0] ?? null,
      moods,
      mood: moods[0] ?? null,
      scent_types: scentTypes,
      scent_type: scentTypes[0] ?? null,
      bottle_size:
        patch.bottle_size === undefined
          ? oil.bottle_size
          : patch.bottle_size?.trim() || null,
      catalog_number: oil.catalog_number,
      set_count: oil.set_count,
      image_url: oil.image_url,
      is_running_low: status === "owned" && oil.is_running_low,
      aroma_notes: oil.aroma_notes,
      created_at: oil.created_at,
      updated_at: new Date().toISOString(),
    };
  });
  const { data, error } = await supabase
    .from("apothecary_oils")
    .upsert(payloads, { onConflict: "id" })
    .select(OIL_SELECT);
  if (error) {
    logSupabaseError("bulkUpdateApothecaryOils upsert", error);
    return { data: null, error };
  }
  return {
    data: (data ?? []).map((row) => normalizeOil(row as Record<string, unknown>)),
    error: null,
  };
}

export async function bulkDeleteApothecaryOils(
  supabase: SupabaseClient,
  ids: string[],
) {
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  if (!uniqueIds.length) return { error: null };
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };
  const { error } = await supabase
    .from("apothecary_oils")
    .delete()
    .eq("user_id", user.id)
    .in("id", uniqueIds);
  if (error) logSupabaseError("bulkDeleteApothecaryOils", error);
  return { error };
}

export async function saveApothecaryOil(
  supabase: SupabaseClient,
  input: ApothecaryOilInput,
  id?: string,
) {
  const normalized = normalizedOilInput(input);
  if (!normalized.name) {
    return {
      data: null,
      error: { message: "Oil name is required.", code: "validation_error" } as PostgrestError,
    };
  }
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const query = id
    ? supabase
        .from("apothecary_oils")
        .update({ ...normalized, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("user_id", user.id)
    : supabase.from("apothecary_oils").insert({
        ...normalized,
        user_id: user.id,
      });
  const { data, error } = await query.select(OIL_SELECT).single();
  if (error) {
    logSupabaseError("saveApothecaryOil", error);
    return { data: null, error };
  }
  return { data: normalizeOil(data as Record<string, unknown>), error: null };
}

export async function updateApothecaryOil(
  supabase: SupabaseClient,
  id: string,
  patch: Partial<Pick<ApothecaryOilRow, "status" | "is_running_low">>,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };
  const { data, error } = await supabase
    .from("apothecary_oils")
    .update({
      ...patch,
      ...(patch.status ? { ownership_status: patch.status } : {}),
      ...(patch.status === "wishlist" ? { is_running_low: false } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(OIL_SELECT)
    .single();
  if (error) {
    logSupabaseError("updateApothecaryOil", error);
    return { data: null, error };
  }
  return { data: normalizeOil(data as Record<string, unknown>), error: null };
}

export async function deleteApothecaryOil(
  supabase: SupabaseClient,
  id: string,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };
  const { error } = await supabase
    .from("apothecary_oils")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) logSupabaseError("deleteApothecaryOil", error);
  return { error };
}

export async function saveApothecaryBlend(
  supabase: SupabaseClient,
  input: {
    id?: string;
    title: string;
    recipe: ApothecaryBlendOil[];
    setActive: boolean;
    isSavedFormula?: boolean;
  },
) {
  const title = input.title.trim();
  if (
    !title ||
    input.recipe.length < 1 ||
    input.recipe.length > 3 ||
    input.recipe.some(
      (item) =>
        !item.oil_id.trim() ||
        !item.oil_name.trim() ||
        !["top", "middle", "base"].includes(item.note_tier) ||
        !Number.isInteger(item.drops) ||
        item.drops < 1 ||
        item.drops > 6,
    )
  ) {
    return {
      data: null,
      diffuseLog: null,
      error: { message: "Add a blend name and 1–3 valid oils.", code: "validation_error" } as PostgrestError,
    };
  }
  const recipe = input.recipe.map((item) => ({
    ...item,
    oil_id: item.oil_id.trim(),
    oil_name: item.oil_name.trim(),
    note_tier: item.note_tier.toLowerCase() as ApothecaryBlendOil["note_tier"],
  }));
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) {
    return { data: null, diffuseLog: null, error: authError };
  }

  const { data: blendId, error: saveError } = await supabase.rpc(
    "save_apothecary_blend",
    {
      p_id: input.id ?? null,
      p_title: title,
      p_recipe: recipe,
      p_set_active: input.setActive,
      p_is_saved_formula: input.isSavedFormula ?? true,
    },
  );
  if (saveError) {
    logSupabaseError("saveApothecaryBlend", saveError);
    return { data: null, diffuseLog: null, error: saveError };
  }
  if (typeof blendId !== "string") {
    const error = { message: "The saved blend could not be loaded." } as PostgrestError;
    return { data: null, diffuseLog: null, error };
  }

  let diffuseLog: ApothecaryDiffuseLog | null = null;
  let diffuseLogError: PostgrestError | null = null;
  if (input.setActive) {
    const diffusedAt = new Date().toISOString();
    const { data: diffuseLogData, error: diffuseLogInsertError } = await supabase
      .from("apothecary_diffuse_logs")
      .insert({
        user_id: user.id,
        blend_id: blendId,
        title,
        oil_ids: recipe.map((item) => item.oil_id),
        recipe,
        diffused_at: diffusedAt,
      })
      .select(DIFFUSE_LOG_SELECT)
      .single();
    if (diffuseLogInsertError) {
      logSupabaseError("saveApothecaryBlend diffuse log", diffuseLogInsertError);
      diffuseLogError = diffuseLogInsertError;
    } else {
      diffuseLog = normalizeDiffuseLog(
        diffuseLogData as Record<string, unknown>,
      );
    }
  }

  const { data, error } = await supabase
    .from("apothecary_blends")
    .select(BLEND_SELECT)
    .eq("id", blendId)
    .eq("user_id", user.id)
    .single();
  if (error) {
    logSupabaseError("saveApothecaryBlend fetch", error);
    return { data: null, diffuseLog, error: diffuseLogError ?? error };
  }
  const blend = normalizeBlend(data as Record<string, unknown>);
  return { data: blend, diffuseLog, error: diffuseLogError };
}

export async function emptyApothecaryDiffuser(
  supabase: SupabaseClient,
  blendId?: string,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };

  let query = supabase
    .from("apothecary_blends")
    .update({
      is_active_diffuser: false,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", user.id);
  if (blendId) query = query.eq("id", blendId);

  const { error } = await query;
  if (error) logSupabaseError("emptyApothecaryDiffuser", error);
  return { error };
}

export async function deleteApothecaryBlend(
  supabase: SupabaseClient,
  id: string,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };
  const { error } = await supabase
    .from("apothecary_blends")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) logSupabaseError("deleteApothecaryBlend", error);
  return { error };
}

export async function logApothecaryRitual(
  supabase: SupabaseClient,
  blend: Pick<ApothecaryBlendRow, "id" | "title">,
  entryDate: string,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { awarded: false, error: authError };

  const result = await supabase.from("tidy_point_logs").insert(tidyPointLogPayload({
    user_id: user.id,
    points: 5,
    kind: "apothecary",
    reason: `Diffuser Ritual: ${blend.title}`,
    persist_reason: true,
    apothecary_ritual_date: entryDate,
    created_at: entryDate === todayLocalDateIso()
      ? new Date().toISOString()
      : createdAtLocalNoonIso(entryDate),
  }));
  if (result.error?.code === "23505") {
    return { awarded: false, error: null };
  }
  if (result.error) logSupabaseError("logApothecaryRitual", result.error);
  return { awarded: !result.error, error: result.error };
}
