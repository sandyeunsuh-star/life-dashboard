import type { SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "@/lib/supabase/errors";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import type {
  TemperatureBlanketBandInput,
  TemperatureBlanketBandRow,
  TemperatureBlanketDayRow,
  UpsertTemperatureBlanketDayInput,
} from "@/lib/supabase/types/temperature-blanket";

const BAND_SELECT =
  "id, user_id, min_temp_f, max_temp_f, yarn_name, hex_color, brand, sort_order, created_at, updated_at";
const DAY_SELECT =
  "id, user_id, day_date, temp_f, temp_c, is_knitted, note, created_at, updated_at";

function nullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeBand(row: Record<string, unknown>): TemperatureBlanketBandRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    min_temp_f: nullableNumber(row.min_temp_f),
    max_temp_f: nullableNumber(row.max_temp_f),
    yarn_name: row.yarn_name as string,
    hex_color: row.hex_color as string,
    brand: typeof row.brand === "string" ? row.brand : null,
    sort_order: Number(row.sort_order),
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

function normalizeDay(row: Record<string, unknown>): TemperatureBlanketDayRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    day_date: row.day_date as string,
    temp_f: Number(row.temp_f),
    temp_c: Number(row.temp_c),
    is_knitted: Boolean(row.is_knitted),
    note: typeof row.note === "string" ? row.note : null,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

function cleanBrand(value: string | null | undefined): string | null {
  return value?.trim() || null;
}

function validBandInput(input: TemperatureBlanketBandInput) {
  return (
    input.yarn_name.trim().length > 0 &&
    /^#[0-9a-f]{6}$/i.test(input.hex_color) &&
    (input.min_temp_f === null ||
      input.max_temp_f === null ||
      input.min_temp_f <= input.max_temp_f)
  );
}

export async function listTemperatureBlanketBands(supabase: SupabaseClient) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("temperature_blanket_bands")
    .select(BAND_SELECT)
    .eq("user_id", user.id)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    logSupabaseError("listTemperatureBlanketBands", error);
    return { data: null, error };
  }
  return {
    data: (data ?? []).map((row) =>
      normalizeBand(row as Record<string, unknown>),
    ),
    error: null,
  };
}

export async function listTemperatureBlanketDays(supabase: SupabaseClient) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("temperature_blanket_days")
    .select(DAY_SELECT)
    .eq("user_id", user.id)
    .gte("day_date", "2027-01-01")
    .lte("day_date", "2027-12-31")
    .order("day_date", { ascending: true });

  if (error) {
    logSupabaseError("listTemperatureBlanketDays", error);
    return { data: null, error };
  }
  return {
    data: (data ?? []).map((row) =>
      normalizeDay(row as Record<string, unknown>),
    ),
    error: null,
  };
}

export async function initializeTemperatureBlanketBands(
  supabase: SupabaseClient,
  bands: TemperatureBlanketBandInput[],
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data: existing, error: readError } = await supabase
    .from("temperature_blanket_bands")
    .select("id")
    .eq("user_id", user.id)
    .limit(1);

  if (readError) {
    logSupabaseError("initializeTemperatureBlanketBands check", readError);
    return { data: null, error: readError };
  }
  if (existing?.length) return listTemperatureBlanketBands(supabase);

  const { data, error } = await supabase
    .from("temperature_blanket_bands")
    .insert(
      bands.map((band, sort_order) => ({
        ...band,
        user_id: user.id,
        sort_order,
      })),
    )
    .select(BAND_SELECT);

  if (error) {
    logSupabaseError("initializeTemperatureBlanketBands", error);
    return { data: null, error };
  }
  return {
    data: (data ?? []).map((row) =>
      normalizeBand(row as Record<string, unknown>),
    ),
    error: null,
  };
}

export async function createTemperatureBlanketBand(
  supabase: SupabaseClient,
  input: TemperatureBlanketBandInput,
) {
  if (!validBandInput(input)) {
    return { data: null, error: { message: "Check the yarn band details." } };
  }
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data: orderRows, error: orderError } = await supabase
    .from("temperature_blanket_bands")
    .select("sort_order")
    .eq("user_id", user.id)
    .order("sort_order", { ascending: false })
    .limit(1);
  if (orderError) {
    logSupabaseError("createTemperatureBlanketBand order", orderError);
    return { data: null, error: orderError };
  }
  const sort_order = Number(orderRows?.[0]?.sort_order ?? -1) + 1;

  const { data, error } = await supabase
    .from("temperature_blanket_bands")
    .insert({
      ...input,
      yarn_name: input.yarn_name.trim(),
      brand: cleanBrand(input.brand),
      user_id: user.id,
      sort_order,
    })
    .select(BAND_SELECT)
    .single();

  if (error) {
    logSupabaseError("createTemperatureBlanketBand", error);
    return { data: null, error };
  }
  return {
    data: normalizeBand(data as Record<string, unknown>),
    error: null,
  };
}

export async function updateTemperatureBlanketBand(
  supabase: SupabaseClient,
  id: string,
  input: TemperatureBlanketBandInput,
) {
  if (!validBandInput(input)) {
    return { data: null, error: { message: "Check the yarn band details." } };
  }
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("temperature_blanket_bands")
    .update({
      ...input,
      yarn_name: input.yarn_name.trim(),
      brand: cleanBrand(input.brand),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(BAND_SELECT)
    .single();

  if (error) {
    logSupabaseError("updateTemperatureBlanketBand", error);
    return { data: null, error };
  }
  return {
    data: normalizeBand(data as Record<string, unknown>),
    error: null,
  };
}

export async function reorderTemperatureBlanketBands(
  supabase: SupabaseClient,
  orderedIds: string[],
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };

  const updates = await Promise.all(
    orderedIds.map((id, sort_order) =>
      supabase
        .from("temperature_blanket_bands")
        .update({ sort_order, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("user_id", user.id),
    ),
  );
  const failed = updates.find((result) => result.error);
  if (failed?.error) {
    logSupabaseError("reorderTemperatureBlanketBands", failed.error);
    return { error: failed.error };
  }
  return { error: null };
}

export async function deleteTemperatureBlanketBand(
  supabase: SupabaseClient,
  id: string,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { error: authError };

  const { error } = await supabase
    .from("temperature_blanket_bands")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) logSupabaseError("deleteTemperatureBlanketBand", error);
  return { error };
}

export async function upsertTemperatureBlanketDay(
  supabase: SupabaseClient,
  input: UpsertTemperatureBlanketDayInput,
) {
  if (
    input.day_date < "2027-01-01" ||
    input.day_date > "2027-12-31" ||
    !Number.isFinite(input.temp_f) ||
    !Number.isFinite(input.temp_c)
  ) {
    return { data: null, error: { message: "Check the date and temperature." } };
  }
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const { data, error } = await supabase
    .from("temperature_blanket_days")
    .upsert(
      {
        user_id: user.id,
        day_date: input.day_date,
        temp_f: input.temp_f,
        temp_c: input.temp_c,
        is_knitted: input.is_knitted,
        note: cleanBrand(input.note),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,day_date" },
    )
    .select(DAY_SELECT)
    .single();

  if (error) {
    logSupabaseError("upsertTemperatureBlanketDay", error);
    return { data: null, error };
  }
  return {
    data: normalizeDay(data as Record<string, unknown>),
    error: null,
  };
}
