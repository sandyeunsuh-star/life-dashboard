import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import {
  DEFAULT_QUICK_COPY,
  type QuickCopySettings,
  type RecurringTemplate,
} from "@/lib/weekly/constants";
import {
  normalizeRecurringTemplate,
  serializeRecurringTemplateForStorage,
} from "@/lib/weekly/plan-helpers";

import { normalizePinnedNavHrefs } from "@/lib/navigation/sidebar-nav";

import { logSupabaseError } from "../errors";
import { requireAuthUser } from "../require-auth-user";
import type { UserSettingsRow } from "../types/user-settings";

function normalizeQuickCopy(raw: unknown): QuickCopySettings {
  const base = { ...DEFAULT_QUICK_COPY };
  if (!raw || typeof raw !== "object") return base;
  const record = raw as Record<string, unknown>;
  if (typeof record.korean_address === "string") {
    base.korean_address = record.korean_address;
  }
  if (typeof record.english_address === "string") {
    base.english_address = record.english_address;
  }
  if (typeof record.customs_id === "string") {
    base.customs_id = record.customs_id;
  }
  return base;
}

function normalizeRow(row: UserSettingsRow): UserSettingsRow {
  return {
    ...row,
    quick_copy: normalizeQuickCopy(row.quick_copy),
    recurring_template: normalizeRecurringTemplate(row.recurring_template),
    home_banner_url: row.home_banner_url?.trim() || null,
    home_banner_color: /^#[0-9a-f]{6}$/i.test(row.home_banner_color)
      ? row.home_banner_color
      : "#EFECE6",
    pinned_nav_hrefs: normalizePinnedNavHrefs(row.pinned_nav_hrefs),
  };
}

const SETTINGS_SELECT =
  "user_id, quick_copy, recurring_template, home_banner_url, home_banner_color, pinned_nav_hrefs, updated_at";

export async function getUserSettings(supabase: SupabaseClient) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) {
    return { data: null, error: authError };
  }

  const { data, error } = await supabase
    .from("user_settings")
    .select(SETTINGS_SELECT)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    logSupabaseError("getUserSettings", error);
    return { data: null, error };
  }

  if (!data) {
    return { data: null, error: null };
  }

  return { data: normalizeRow(data as UserSettingsRow), error: null };
}

export async function getOrCreateUserSettings(supabase: SupabaseClient) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) {
    return { data: null, error: authError };
  }

  const existing = await getUserSettings(supabase);
  if (existing.error) return existing;
  if (existing.data) return existing;

  const { data, error } = await supabase
    .from("user_settings")
    .insert({
      user_id: user.id,
      quick_copy: DEFAULT_QUICK_COPY,
      home_banner_color: "#EFECE6",
    })
    .select(SETTINGS_SELECT)
    .single();

  if (error) {
    logSupabaseError("getOrCreateUserSettings", error);
    return { data: null, error };
  }

  return { data: normalizeRow(data as UserSettingsRow), error: null };
}

export async function updateUserQuickCopy(
  supabase: SupabaseClient,
  quickCopy: QuickCopySettings,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) {
    return { data: null, error: authError };
  }

  const { data, error } = await supabase
    .from("user_settings")
    .upsert(
      {
        user_id: user.id,
        quick_copy: quickCopy,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    )
    .select(SETTINGS_SELECT)
    .single();

  if (error) {
    logSupabaseError("updateUserQuickCopy", error);
    return { data: null, error: error as PostgrestError };
  }

  return { data: normalizeRow(data as UserSettingsRow), error: null };
}

export async function updateRecurringTemplate(
  supabase: SupabaseClient,
  template: RecurringTemplate,
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) {
    return { data: null, error: authError };
  }

  const { data, error } = await supabase
    .from("user_settings")
    .upsert(
      {
        user_id: user.id,
        recurring_template: serializeRecurringTemplateForStorage(template),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    )
    .select(SETTINGS_SELECT)
    .single();

  if (error) {
    logSupabaseError("updateRecurringTemplate", error);
    return { data: null, error: error as PostgrestError };
  }

  return { data: normalizeRow(data as UserSettingsRow), error: null };
}

export async function updateHomeBanner(
  supabase: SupabaseClient,
  patch: {
    home_banner_url?: string | null;
    home_banner_color?: string;
  },
) {
  if (
    patch.home_banner_color !== undefined &&
    !/^#[0-9a-f]{6}$/i.test(patch.home_banner_color)
  ) {
    return {
      data: null,
      error: {
        message: "Banner color must be a six-digit hex value.",
        code: "validation_error",
      } as PostgrestError,
    };
  }
  if (
    patch.home_banner_url !== undefined &&
    patch.home_banner_url !== null &&
    !/^https?:\/\//i.test(patch.home_banner_url)
  ) {
    return {
      data: null,
      error: {
        message: "Banner image URL must use HTTP or HTTPS.",
        code: "validation_error",
      } as PostgrestError,
    };
  }

  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) return { data: null, error: authError };

  const existing = await getOrCreateUserSettings(supabase);
  if (existing.error || !existing.data) {
    return { data: null, error: existing.error };
  }

  const { data, error } = await supabase
    .from("user_settings")
    .update({
      ...patch,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", user.id)
    .select(SETTINGS_SELECT)
    .single();

  if (error) {
    logSupabaseError("updateHomeBanner", error);
    return { data: null, error: error as PostgrestError };
  }

  return { data: normalizeRow(data as UserSettingsRow), error: null };
}

export async function updatePinnedNavHrefs(
  supabase: SupabaseClient,
  pinnedNavHrefs: string[],
) {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) {
    return { data: null, error: authError };
  }

  const pinned_nav_hrefs = normalizePinnedNavHrefs(pinnedNavHrefs);

  const { data, error } = await supabase
    .from("user_settings")
    .upsert(
      {
        user_id: user.id,
        pinned_nav_hrefs,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    )
    .select(SETTINGS_SELECT)
    .single();

  if (error) {
    logSupabaseError("updatePinnedNavHrefs", error);
    return { data: null, error: error as PostgrestError };
  }

  return { data: normalizeRow(data as UserSettingsRow), error: null };
}