import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "@/lib/supabase/errors";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import type {
  MusicLoungeSnapshot,
  MusicVinyl,
  MusicVinylCsvRow,
  MusicVinylInput,
} from "@/lib/supabase/types/music-lounge";

const MUSIC_VINYL_SELECT =
  "id, user_id, title, artist, status, cover_url, release_year, genre, styles, master_release_code, barcode, purchase_date, pressing_color, rpm, condition, tracks, favorite_tracks, listening_notes, moods, is_spinning, spin_count, created_at, updated_at";

function authError(error: Error | null): PostgrestError | null {
  return error
    ? ({ message: error.message, code: error.name } as PostgrestError)
    : null;
}

function report(action: string, error: PostgrestError) {
  logSupabaseError(action, error);
  return { data: null, error };
}

function nullableText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function textList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(
    value
      .filter((entry): entry is string => typeof entry === "string")
      .map((entry) => entry.trim())
      .filter(Boolean),
  )];
}

function normalizeMusicVinyl(row: Record<string, unknown>): MusicVinyl {
  if (row.status !== "owned" && row.status !== "wishlist") {
    throw new Error(`Unexpected music vinyl status: ${String(row.status)}`);
  }
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    title: String(row.title ?? ""),
    artist: String(row.artist ?? ""),
    status: row.status,
    cover_url: nullableText(row.cover_url),
    release_year: row.release_year == null ? null : Number(row.release_year),
    genre: nullableText(row.genre),
    styles: textList(row.styles),
    master_release_code: nullableText(row.master_release_code),
    barcode: nullableText(row.barcode),
    purchase_date: nullableText(row.purchase_date),
    pressing_color: nullableText(row.pressing_color),
    rpm: row.rpm == null ? null : Number(row.rpm),
    condition: nullableText(row.condition),
    tracks: textList(row.tracks),
    favorite_tracks: textList(row.favorite_tracks),
    listening_notes: nullableText(row.listening_notes),
    moods: textList(row.moods),
    is_spinning: Boolean(row.is_spinning),
    spin_count: Number(row.spin_count ?? 0),
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

function normalizeInput(input: MusicVinylInput): MusicVinylInput {
  return {
    title: input.title.trim(),
    artist: input.artist.trim(),
    status: input.status,
    cover_url: nullableText(input.cover_url),
    release_year:
      input.release_year != null && Number.isInteger(input.release_year)
        ? input.release_year
        : null,
    genre: nullableText(input.genre),
    styles: textList(input.styles),
    master_release_code: nullableText(input.master_release_code),
    barcode: nullableText(input.barcode),
    purchase_date: nullableText(input.purchase_date),
    pressing_color: nullableText(input.pressing_color),
    rpm: input.rpm != null && Number.isInteger(input.rpm) ? input.rpm : null,
    condition: nullableText(input.condition),
    tracks: textList(input.tracks),
    favorite_tracks: textList(input.favorite_tracks),
    listening_notes: nullableText(input.listening_notes),
    moods: textList(input.moods),
  };
}

function identity(title: string, artist: string) {
  return `${title.trim().toLocaleLowerCase()}\u0000${artist.trim().toLocaleLowerCase()}`;
}

function masterCode(value: string | null) {
  return value?.trim().toLocaleLowerCase() ?? "";
}

export async function fetchMusicLoungeSnapshot(
  supabase: SupabaseClient,
): Promise<{ data: MusicLoungeSnapshot | null; error: PostgrestError | null }> {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const { data, error } = await supabase
    .from("music_vinyls")
    .select(MUSIC_VINYL_SELECT)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) return report("fetchMusicLoungeSnapshot", error);
  return {
    data: {
      records: (data ?? []).map((row) =>
        normalizeMusicVinyl(row as Record<string, unknown>),
      ),
    },
    error: null,
  };
}

export async function saveMusicVinyl(
  supabase: SupabaseClient,
  input: MusicVinylInput,
  id?: string,
): Promise<{ data: MusicVinyl | null; error: PostgrestError | null }> {
  const normalized = normalizeInput(input);
  if (!normalized.title || !normalized.artist) {
    return {
      data: null,
      error: {
        message: "Album title and artist are required.",
        code: "validation_error",
      } as PostgrestError,
    };
  }
  if (
    normalized.release_year !== null &&
    (normalized.release_year < 1 || normalized.release_year > 9999)
  ) {
    return {
      data: null,
      error: { message: "Release year must be a valid year.", code: "validation_error" } as PostgrestError,
    };
  }
  if (
    normalized.rpm !== null &&
    ![33, 45, 78].includes(normalized.rpm)
  ) {
    return {
      data: null,
      error: { message: "RPM must be 33, 45, or 78.", code: "validation_error" } as PostgrestError,
    };
  }

  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };
  const payload = {
    ...normalized,
    ...(normalized.status === "wishlist" ? { is_spinning: false } : {}),
    updated_at: new Date().toISOString(),
  };
  const query = id
    ? supabase
        .from("music_vinyls")
        .update(payload)
        .eq("id", id)
        .eq("user_id", user.id)
    : supabase.from("music_vinyls").insert({ ...payload, user_id: user.id });
  const { data, error } = await query.select(MUSIC_VINYL_SELECT).single();
  if (error) return report("saveMusicVinyl", error);
  return {
    data: normalizeMusicVinyl(data as Record<string, unknown>),
    error: null,
  };
}

export async function importMusicVinyls(
  supabase: SupabaseClient,
  rows: MusicVinylCsvRow[],
): Promise<{ data: MusicVinyl[] | null; error: PostgrestError | null }> {
  const normalized = rows.map(normalizeInput);
  if (!normalized.length || normalized.some((row) => !row.title || !row.artist)) {
    return {
      data: null,
      error: {
        message: "Import rows must include both title and artist.",
        code: "validation_error",
      } as PostgrestError,
    };
  }
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const { data: existingRows, error: selectError } = await supabase
    .from("music_vinyls")
    .select(MUSIC_VINYL_SELECT)
    .eq("user_id", user.id);
  if (selectError) return report("importMusicVinyls existing records", selectError);

  const byIdentity = new Map<string, MusicVinyl>();
  const byMasterCode = new Map<string, MusicVinyl>();
  for (const rawRow of existingRows ?? []) {
    const record = normalizeMusicVinyl(rawRow as Record<string, unknown>);
    const key = identity(record.title, record.artist);
    if (!byIdentity.has(key)) byIdentity.set(key, record);
    const code = masterCode(record.master_release_code);
    if (code && !byMasterCode.has(code)) byMasterCode.set(code, record);
  }

  type ImportPayload = Omit<MusicVinyl, "id" | "created_at"> & {
    id?: string;
  };
  const payloads = new Map<string, ImportPayload>();
  const queuedByIdentity = new Map<string, string>();
  const queuedByMasterCode = new Map<string, string>();
  normalized.forEach((row) => {
    const rowIdentity = identity(row.title, row.artist);
    const code = masterCode(row.master_release_code);
    const matched =
      (code ? byMasterCode.get(code) : undefined) ?? byIdentity.get(rowIdentity);
    const queuedKey =
      (code ? queuedByMasterCode.get(code) : undefined) ??
      queuedByIdentity.get(rowIdentity);
    const targetKey = matched?.id ?? queuedKey ?? rowIdentity;
    const priorPayload = payloads.get(targetKey);
    const prior: Partial<MusicVinyl> | undefined = matched ?? priorPayload;
    const merged: ImportPayload = {
      ...row,
      cover_url: row.cover_url ?? prior?.cover_url ?? null,
      release_year: row.release_year ?? prior?.release_year ?? null,
      genre: row.genre ?? prior?.genre ?? null,
      styles: row.styles.length ? row.styles : prior?.styles ?? [],
      master_release_code:
        row.master_release_code ?? prior?.master_release_code ?? null,
      barcode: row.barcode ?? prior?.barcode ?? null,
      purchase_date: row.purchase_date ?? prior?.purchase_date ?? null,
      pressing_color: prior?.pressing_color ?? null,
      rpm: prior?.rpm ?? null,
      condition: prior?.condition ?? null,
      tracks: row.tracks.length ? row.tracks : prior?.tracks ?? [],
      favorite_tracks: prior?.favorite_tracks ?? [],
      listening_notes: prior?.listening_notes ?? null,
      moods: prior?.moods ?? [],
      is_spinning: prior?.is_spinning ?? false,
      spin_count: prior?.spin_count ?? 0,
      user_id: user.id,
      updated_at: new Date().toISOString(),
      ...(matched?.id ? { id: matched.id } : {}),
    };
    payloads.set(targetKey, merged);
    if (!matched) {
      queuedByIdentity.set(rowIdentity, targetKey);
    }
    if (code) queuedByMasterCode.set(code, targetKey);
  });

  const payload = [...payloads.values()];
  const { data, error } = await supabase
    .from("music_vinyls")
    .upsert(payload, { onConflict: "id" })
    .select(MUSIC_VINYL_SELECT);
  if (error) return report("importMusicVinyls upsert", error);
  return {
    data: (data ?? []).map((row) =>
      normalizeMusicVinyl(row as Record<string, unknown>),
    ),
    error: null,
  };
}

export async function setMusicVinylSpinning(
  supabase: SupabaseClient,
  id: string,
  incrementSpin = false,
): Promise<{ data: MusicVinyl | null; error: PostgrestError | null }> {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };

  const { data: resultId, error: spinError } = await supabase.rpc(
    "set_music_vinyl_spinning",
    { p_id: id, p_increment_spin: incrementSpin },
  );
  if (spinError) return report("setMusicVinylSpinning", spinError);
  if (typeof resultId !== "string") {
    return {
      data: null,
      error: { message: "The record could not be put on the turntable.", code: "not_found" } as PostgrestError,
    };
  }

  const { data, error } = await supabase
    .from("music_vinyls")
    .select(MUSIC_VINYL_SELECT)
    .eq("id", resultId)
    .eq("user_id", user.id)
    .single();
  if (error) return report("setMusicVinylSpinning fetch", error);
  return {
    data: normalizeMusicVinyl(data as Record<string, unknown>),
    error: null,
  };
}

export async function takeOffMusicTurntable(
  supabase: SupabaseClient,
  id: string,
): Promise<{ data: MusicVinyl | null; error: PostgrestError | null }> {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };
  const { data, error } = await supabase
    .from("music_vinyls")
    .update({ is_spinning: false, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(MUSIC_VINYL_SELECT)
    .single();
  if (error) return report("takeOffMusicTurntable", error);
  return {
    data: normalizeMusicVinyl(data as Record<string, unknown>),
    error: null,
  };
}

export async function updateMusicVinylCover(
  supabase: SupabaseClient,
  id: string,
  coverUrl: string,
): Promise<{ data: MusicVinyl | null; error: PostgrestError | null }> {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };
  const { data, error } = await supabase
    .from("music_vinyls")
    .update({ cover_url: coverUrl, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(MUSIC_VINYL_SELECT)
    .single();
  if (error) return report("updateMusicVinylCover", error);
  return {
    data: normalizeMusicVinyl(data as Record<string, unknown>),
    error: null,
  };
}

export async function updateMusicVinylStatus(
  supabase: SupabaseClient,
  id: string,
  status: MusicVinyl["status"],
): Promise<{ data: MusicVinyl | null; error: PostgrestError | null }> {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };
  const { data, error } = await supabase
    .from("music_vinyls")
    .update({
      status,
      ...(status === "wishlist" ? { is_spinning: false } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(MUSIC_VINYL_SELECT)
    .single();
  if (error) return report("updateMusicVinylStatus", error);
  return {
    data: normalizeMusicVinyl(data as Record<string, unknown>),
    error: null,
  };
}
