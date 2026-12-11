import { requireSupabaseUser } from "@/lib/api/require-user";
import type { UpsertKitchenRecipeInput } from "@/lib/supabase/types/kitchen";

const PAPRIKA_LOGIN = "https://www.paprikaapp.com/api/v2/account/login/";
const PAPRIKA_V1_SYNC = "https://www.paprikaapp.com/api/v1/sync/";
const PAPRIKA_V2_SYNC = "https://www.paprikaapp.com/api/v2/sync/";
const USER_AGENT = "LifeDashboard/1.0 (Kitchen Paprika sync)";

type PaprikaAuth =
  | { mode: "v2"; token: string }
  | { mode: "v1"; email: string; password: string };

type PaprikaLoginResponse = {
  result?: { token?: string };
  error?: unknown;
  message?: unknown;
};

type PaprikaCategory = { uid?: string; name?: string };
type PaprikaCategoryRef = { uid?: string; name?: string };
type PaprikaRecipeStub = {
  uid?: string;
  name?: string;
  hash?: string;
  in_trash?: boolean;
  categories?: string[] | string | PaprikaCategoryRef[];
  category?: string;
};

const PAPRIKA_FETCH_TIMEOUT_MS = 8000;
const RECIPE_DETAIL_FETCH_TIMEOUT_MS = 6000;
const RECIPE_DETAIL_CHUNK_SIZE = 40;
const RECIPE_DETAIL_CONCURRENCY = 10;

type ExistingKitchenRecipeRow = {
  paprika_uid: string;
  paprika_hash: string | null;
  title: string;
  categories: string[];
  ingredients_text: string | null;
  directions_text: string | null;
  prep_time: string | null;
  cook_time: string | null;
  source_url: string | null;
  photo_url: string | null;
  is_spotlight: boolean;
};

async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs = PAPRIKA_FETCH_TIMEOUT_MS,
): Promise<Response> {
  return fetch(url, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
  });
}

function stubContentHash(stub: PaprikaRecipeStub): string | null {
  return typeof stub.hash === "string" && stub.hash.trim()
    ? stub.hash.trim()
    : null;
}

function detailContentHash(detail: Record<string, unknown>): string | null {
  return typeof detail.hash === "string" && detail.hash.trim()
    ? detail.hash.trim()
    : null;
}

function shouldFetchRecipeDetail(
  stub: PaprikaRecipeStub,
  existing: ExistingKitchenRecipeRow | undefined,
  matchedOnList: boolean,
): boolean {
  const hash = stubContentHash(stub);
  if (!hash) return true;
  if (!existing?.paprika_hash || existing.paprika_hash !== hash) return true;
  if (matchedOnList) return false;
  return existing.is_spotlight;
}

function existingRowToUpsert(
  existing: ExistingKitchenRecipeRow,
  syncedAt: string,
): UpsertKitchenRecipeInput {
  return {
    paprika_uid: existing.paprika_uid,
    paprika_hash: existing.paprika_hash,
    title: existing.title,
    categories: existing.categories ?? [],
    ingredients_text: existing.ingredients_text,
    directions_text: existing.directions_text,
    prep_time: existing.prep_time,
    cook_time: existing.cook_time,
    source_url: existing.source_url,
    photo_url: existing.photo_url,
    is_spotlight: true,
    synced_at: syncedAt,
  };
}

function normCategoryToken(value: string): string {
  return value.trim().toLowerCase();
}

function tokenMatchesTarget(
  token: string,
  targetUid: string,
  targetName: string,
): boolean {
  const normalized = normCategoryToken(token);
  return normalized === targetUid || normalized === targetName;
}

/** Handles Paprika category fields as string, comma-separated string, or array of strings / { uid, name }. */
function recipeMatchesCategory(
  rawCategories: unknown,
  targetUid: string,
  targetName: string,
): boolean {
  if (rawCategories == null) return false;

  if (Array.isArray(rawCategories)) {
    for (const entry of rawCategories) {
      if (typeof entry === "string") {
        if (tokenMatchesTarget(entry, targetUid, targetName)) return true;
      } else if (entry && typeof entry === "object") {
        const obj = entry as PaprikaCategoryRef;
        if (
          typeof obj.uid === "string" &&
          tokenMatchesTarget(obj.uid, targetUid, targetName)
        ) {
          return true;
        }
        if (
          typeof obj.name === "string" &&
          tokenMatchesTarget(obj.name, targetUid, targetName)
        ) {
          return true;
        }
      }
    }
    return false;
  }

  if (typeof rawCategories === "string") {
    for (const part of rawCategories.split(",")) {
      if (tokenMatchesTarget(part, targetUid, targetName)) return true;
    }
    return false;
  }

  return false;
}

function recipeStubInTrash(stub: PaprikaRecipeStub): boolean {
  return stub.in_trash === true;
}

function recipeRecordInTrash(detail: Record<string, unknown>): boolean {
  return detail.in_trash === true;
}

function stubMatchesSpotlight(
  stub: PaprikaRecipeStub,
  targetUid: string,
  targetName: string,
): boolean {
  if (recipeMatchesCategory(stub.categories, targetUid, targetName)) return true;
  if (typeof stub.category === "string") {
    return recipeMatchesCategory(stub.category, targetUid, targetName);
  }
  return false;
}

function detailMatchesSpotlight(
  detail: Record<string, unknown>,
  targetUid: string,
  targetName: string,
): boolean {
  if (recipeMatchesCategory(detail.categories, targetUid, targetName)) return true;
  if (typeof detail.category === "string") {
    return recipeMatchesCategory(detail.category, targetUid, targetName);
  }
  return false;
}

function firstNonEmptyCategorySamples(
  stubs: PaprikaRecipeStub[],
  limit = 5,
): unknown[] {
  const samples: unknown[] = [];
  for (const stub of stubs) {
    const raw =
      stub.categories ??
      (typeof stub.category === "string" ? stub.category : undefined);
    if (raw == null) continue;
    if (Array.isArray(raw) && raw.length === 0) continue;
    if (typeof raw === "string" && raw.trim().length === 0) continue;
    samples.push(raw);
    if (samples.length >= limit) break;
  }
  return samples;
}

function paprikaErrorToString(value: unknown, fallback: string): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const obj = value as { message?: unknown; code?: unknown };
    if (typeof obj.message === "string") {
      if (typeof obj.code === "string" || typeof obj.code === "number") {
        return `${obj.message} (${obj.code})`;
      }
      return obj.message;
    }
  }
  if (value !== undefined && value !== null) {
    try {
      return JSON.stringify(value);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function extractPaprikaPayloadError(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const record = data as PaprikaLoginResponse;
  if (record.error !== undefined && record.error !== null) {
    return paprikaErrorToString(record.error, "Paprika request failed");
  }
  if (typeof record.message === "string") return record.message;
  return null;
}

function syncUrl(auth: PaprikaAuth, path: string): string {
  const base = auth.mode === "v2" ? PAPRIKA_V2_SYNC : PAPRIKA_V1_SYNC;
  return `${base}${path}`;
}

function authHeaders(auth: PaprikaAuth): HeadersInit {
  const headers: Record<string, string> = { "User-Agent": USER_AGENT };
  if (auth.mode === "v2") {
    headers.Authorization = `Bearer ${auth.token}`;
  } else {
    const cred = Buffer.from(`${auth.email}:${auth.password}`).toString("base64");
    headers.Authorization = `Basic ${cred}`;
  }
  return headers;
}

function categoryRefToId(entry: unknown): string {
  if (typeof entry === "string") return entry.trim();
  if (entry && typeof entry === "object") {
    const obj = entry as PaprikaCategoryRef;
    if (typeof obj.uid === "string" && obj.uid.trim()) return obj.uid.trim();
    if (typeof obj.name === "string" && obj.name.trim()) return obj.name.trim();
  }
  return "";
}

function recipeCategoryUids(stub: PaprikaRecipeStub): string[] {
  if (Array.isArray(stub.categories)) {
    return stub.categories.map(categoryRefToId).filter(Boolean);
  }
  if (typeof stub.categories === "string") {
    return stub.categories
      .split(/[,|]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (typeof stub.category === "string") {
    return stub.category
      .split(/[,|]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function mapDetailToRow(
  detail: Record<string, unknown>,
  categoryNames: Map<string, string>,
): UpsertKitchenRecipeInput | null {
  const uid = typeof detail.uid === "string" ? detail.uid : null;
  const title = typeof detail.name === "string" ? detail.name.trim() : "";
  if (!title) return null;

  const catUids = recipeCategoryUids(detail as PaprikaRecipeStub);
  const categories = catUids.map((id) => categoryNames.get(id) ?? id);

  return {
    paprika_uid: uid,
    paprika_hash: detailContentHash(detail),
    title,
    categories,
    ingredients_text:
      typeof detail.ingredients === "string" ? detail.ingredients : null,
    directions_text:
      typeof detail.directions === "string" ? detail.directions : null,
    prep_time: typeof detail.prep_time === "string" ? detail.prep_time : null,
    cook_time:
      typeof detail.cook_time === "string"
        ? detail.cook_time
        : typeof detail.total_time === "string"
          ? detail.total_time
          : null,
    source_url:
      typeof detail.source_url === "string"
        ? detail.source_url
        : typeof detail.source === "string"
          ? detail.source
          : null,
    photo_url:
      typeof detail.image_url === "string"
        ? detail.image_url
        : typeof detail.photo_url === "string"
          ? detail.photo_url
          : typeof detail.photo === "string"
            ? detail.photo
            : null,
    is_spotlight: true,
  };
}

function unwrapPaprikaResult<T>(payload: unknown): T {
  if (payload && typeof payload === "object" && "result" in payload) {
    const result = (payload as { result?: T }).result;
    if (result !== undefined) return result;
  }
  return payload as T;
}

function pushNonEmptyCategorySample(
  samples: unknown[],
  raw: unknown,
  limit = 5,
): void {
  if (samples.length >= limit || raw == null) return;
  if (Array.isArray(raw) && raw.length === 0) return;
  if (typeof raw === "string" && raw.trim().length === 0) return;
  samples.push(raw);
}

async function paprikaFetch<T>(
  url: string,
  auth: PaprikaAuth,
  timeoutMs = PAPRIKA_FETCH_TIMEOUT_MS,
): Promise<T> {
  const res = await fetchWithTimeout(
    url,
    {
      headers: authHeaders(auth),
      cache: "no-store",
    },
    timeoutMs,
  );
  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const fromBody =
      extractPaprikaPayloadError(parsed) ??
      (typeof parsed === "string" ? parsed : null);
    const detail = fromBody ?? text.slice(0, 200);
    throw new Error(`Paprika request failed (${res.status}): ${detail}`);
  }

  if (parsed && typeof parsed === "object") {
    const apiError = extractPaprikaPayloadError(parsed);
    if (apiError) throw new Error(apiError);
  }

  return (parsed ?? {}) as T;
}

async function loginPaprikaV2(
  email: string,
  password: string,
): Promise<{ token: string | null; error: string | null }> {
  const loginBody = new URLSearchParams({ email, password });
  const loginRes = await fetchWithTimeout(PAPRIKA_LOGIN, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": USER_AGENT,
    },
    body: loginBody.toString(),
    cache: "no-store",
  });

  const text = await loginRes.text();
  let loginJson: PaprikaLoginResponse | null = null;
  if (text) {
    try {
      loginJson = JSON.parse(text) as PaprikaLoginResponse;
    } catch {
      loginJson = null;
    }
  }

  const token = loginJson?.result?.token ?? null;
  if (token) return { token, error: null };

  const messageFromBody =
    (loginJson ? extractPaprikaPayloadError(loginJson) : null) ??
    (!loginRes.ok ? `HTTP ${loginRes.status}` : null);

  if (!loginRes.ok) {
    const hint = text && !loginJson ? ` ${text.slice(0, 120)}` : "";
    return {
      token: null,
      error: `Paprika login failed${messageFromBody ? `: ${messageFromBody}` : ""}.${hint}`.trim(),
    };
  }

  return {
    token: null,
    error:
      messageFromBody ??
      "Paprika login did not return a token. Check your email and password.",
  };
}

async function verifyPaprikaV1(email: string, password: string): Promise<boolean> {
  try {
    await paprikaFetch<unknown>(syncUrl({ mode: "v1", email, password }, "categories/"), {
      mode: "v1",
      email,
      password,
    });
    return true;
  } catch {
    return false;
  }
}

async function resolvePaprikaAuth(
  email: string,
  password: string,
): Promise<{ auth: PaprikaAuth } | { error: string }> {
  const v2 = await loginPaprikaV2(email, password);
  if (v2.token) {
    return { auth: { mode: "v2", token: v2.token } };
  }

  const v1Ok = await verifyPaprikaV1(email, password);
  if (v1Ok) {
    return { auth: { mode: "v1", email, password } };
  }

  const v1Hint =
    " v2 login failed and v1 Basic Auth could not reach your recipe library.";
  return {
    error: `${v2.error ?? "Paprika authentication failed."}${v1Hint}`,
  };
}

export async function POST() {
  const auth = await requireSupabaseUser();
  if (auth.error || !auth.supabase || !auth.user) {
    return auth.error;
  }

  const email = process.env.PAPRIKA_EMAIL?.trim();
  const password = process.env.PAPRIKA_PASSWORD?.trim();
  const spotlightName = (
    process.env.PAPRIKA_SPOTLIGHT_CATEGORY ?? "To Try"
  ).trim();

  const missing: string[] = [];
  if (!email) missing.push("PAPRIKA_EMAIL");
  if (!password) missing.push("PAPRIKA_PASSWORD");
  if (missing.length > 0) {
    return Response.json(
      {
        error: `Missing Paprika credentials. Set ${missing.join(" and ")} in your server environment (e.g. .env.local). Optional: PAPRIKA_SPOTLIGHT_CATEGORY (defaults to "To Try").`,
      },
      { status: 400 },
    );
  }

  const paprikaAuthResult = await resolvePaprikaAuth(email!, password!);
  if ("error" in paprikaAuthResult) {
    return Response.json({ error: paprikaAuthResult.error }, { status: 502 });
  }
  const paprikaAuth = paprikaAuthResult.auth;
  const supabase = auth.supabase;
  const userId = auth.user.id;

  let categories: PaprikaCategory[];
  let recipeStubs: PaprikaRecipeStub[];
  try {
    const catPayload = await paprikaFetch<unknown>(
      syncUrl(paprikaAuth, "categories/"),
      paprikaAuth,
    );
    categories = unwrapPaprikaResult<PaprikaCategory[]>(catPayload) ?? [];

    const recipePayload = await paprikaFetch<unknown>(
      syncUrl(paprikaAuth, "recipes/"),
      paprikaAuth,
    );
    recipeStubs = unwrapPaprikaResult<PaprikaRecipeStub[]>(recipePayload) ?? [];
  } catch (err) {
    const message =
      err instanceof Error ? err.message : paprikaErrorToString(err, "Paprika sync failed");
    return Response.json({ error: message }, { status: 502 });
  }

  const categoryNames = new Map<string, string>();
  for (const cat of categories ?? []) {
    if (cat.uid && cat.name) categoryNames.set(cat.uid, cat.name);
  }

  const availableCategories = (categories ?? [])
    .map((c) => c.name)
    .filter((n): n is string => typeof n === "string" && n.trim().length > 0);

  const spotlightEntry = [...categoryNames.entries()].find(
    ([, name]) => name.toLowerCase() === spotlightName.toLowerCase(),
  );

  if (!spotlightEntry) {
    const list =
      availableCategories.length > 0
        ? availableCategories.join(", ")
        : "(none listed)";
    return Response.json(
      {
        error: `Category '${spotlightName}' not found in Paprika. Your categories: ${list}`,
        availableCategories,
      },
      { status: 400 },
    );
  }

  const [spotlightUidRaw, matchedCategoryName] = spotlightEntry;
  const targetUid = normCategoryToken(spotlightUidRaw);
  const targetName = normCategoryToken(matchedCategoryName);
  const totalRecipesInAccount = (recipeStubs ?? []).length;

  const activeStubs = (recipeStubs ?? []).filter(
    (stub) => stub.uid && !recipeStubInTrash(stub),
  );

  const matched = activeStubs.filter((stub) =>
    stubMatchesSpotlight(stub, targetUid, targetName),
  );

  const syncedAt = new Date().toISOString();
  const cachedSpotlightRows: UpsertKitchenRecipeInput[] = [];
  const detailCategorySamples: unknown[] = [];
  let spotlightUpsertedThisRequest = 0;

  const existingRecipesRes = await supabase
    .from("kitchen_recipes")
    .select(
      "paprika_uid, paprika_hash, title, categories, ingredients_text, directions_text, prep_time, cook_time, source_url, photo_url, is_spotlight",
    )
    .eq("user_id", userId)
    .not("paprika_uid", "is", null);

  if (existingRecipesRes.error) {
    return Response.json(
      { error: existingRecipesRes.error.message },
      { status: 500 },
    );
  }

  const existingByUid = new Map<string, ExistingKitchenRecipeRow>();
  for (const row of existingRecipesRes.data ?? []) {
    if (typeof row.paprika_uid === "string" && row.paprika_uid) {
      existingByUid.set(row.paprika_uid, row as ExistingKitchenRecipeRow);
    }
  }

  type DetailFetchOutcome =
    | { kind: "spotlight"; row: UpsertKitchenRecipeInput }
    | { kind: "checked"; row: UpsertKitchenRecipeInput }
    | { kind: "skip" };

  function checkedTombstoneFromStub(
    stub: PaprikaRecipeStub,
    hash: string | null,
  ): UpsertKitchenRecipeInput {
    const title =
      typeof stub.name === "string" && stub.name.trim()
        ? stub.name.trim()
        : "Recipe";
    return {
      paprika_uid: stub.uid!,
      paprika_hash: hash,
      title,
      categories: [],
      ingredients_text: null,
      directions_text: null,
      prep_time: null,
      cook_time: null,
      source_url: null,
      photo_url: null,
      is_spotlight: false,
      synced_at: syncedAt,
    };
  }

  async function upsertRecipeRows(inputs: UpsertKitchenRecipeInput[]) {
    const withUid = inputs.filter((r) => r.paprika_uid);
    if (withUid.length === 0) return [];

    const payload = withUid.map((row) => ({
      user_id: userId,
      paprika_uid: row.paprika_uid,
      paprika_hash: row.paprika_hash?.trim() || null,
      title: row.title.trim(),
      categories: row.categories ?? [],
      ingredients_text: row.ingredients_text?.trim() || null,
      directions_text: row.directions_text?.trim() || null,
      prep_time: row.prep_time?.trim() || null,
      cook_time: row.cook_time?.trim() || null,
      source_url: row.source_url?.trim() || null,
      photo_url: row.photo_url?.trim() || null,
      is_spotlight: row.is_spotlight !== false,
      reward_points: 25,
      synced_at: syncedAt,
      updated_at: syncedAt,
    }));

    const upsert = await supabase
      .from("kitchen_recipes")
      .upsert(payload, { onConflict: "user_id,paprika_uid" })
      .select(
        "id, user_id, paprika_uid, paprika_hash, title, categories, ingredients_text, directions_text, prep_time, cook_time, source_url, photo_url, is_spotlight, is_cooked, cooked_at, reward_points, synced_at, created_at, updated_at",
      );

    if (upsert.error) {
      throw new Error(upsert.error.message);
    }

    const data = upsert.data ?? [];
    spotlightUpsertedThisRequest += data.filter((r) => r.is_spotlight).length;
    return data;
  }

  async function loadRecipeDetail(
    stub: PaprikaRecipeStub,
  ): Promise<DetailFetchOutcome> {
    try {
      const payload = await paprikaFetch<unknown>(
        syncUrl(paprikaAuth, `recipe/${encodeURIComponent(stub.uid!)}/`),
        paprikaAuth,
        RECIPE_DETAIL_FETCH_TIMEOUT_MS,
      );
      const recipe =
        payload && typeof payload === "object" && !Array.isArray(payload)
          ? ((payload as { result?: unknown }).result ?? payload)
          : {};
      const recipeRecord =
        recipe && typeof recipe === "object" && !Array.isArray(recipe)
          ? (recipe as Record<string, unknown>)
          : {};
      pushNonEmptyCategorySample(detailCategorySamples, recipeRecord.categories);
      if (recipeRecord.categories == null) {
        pushNonEmptyCategorySample(detailCategorySamples, recipeRecord.category);
      }
      if (recipeRecordInTrash(recipeRecord)) return { kind: "skip" };
      const hash =
        detailContentHash(recipeRecord) ?? stubContentHash(stub);
      if (!detailMatchesSpotlight(recipeRecord, targetUid, targetName)) {
        return {
          kind: "checked",
          row: checkedTombstoneFromStub(stub, hash),
        };
      }
      const row = mapDetailToRow(recipeRecord, categoryNames);
      if (!row) {
        return {
          kind: "checked",
          row: checkedTombstoneFromStub(stub, hash),
        };
      }
      return {
        kind: "spotlight",
        row: { ...row, synced_at: syncedAt },
      };
    } catch (err) {
      console.error("[paprika] recipe detail failed:", stub.uid, err);
      return { kind: "skip" };
    }
  }

  /** List endpoint often omits categories; then fetch every active stub and match on detail. */
  const fetchQueue = matched.length > 0 ? matched : activeStubs;
  const matchedUidSet = new Set(
    matched.map((stub) => stub.uid).filter((uid): uid is string => Boolean(uid)),
  );
  const matchedOnList = matched.length > 0;

  const stubsToFetch: PaprikaRecipeStub[] = [];
  for (const stub of fetchQueue) {
    if (!stub.uid) continue;
    const existing = existingByUid.get(stub.uid);
    const onList = matchedUidSet.has(stub.uid);
    if (!shouldFetchRecipeDetail(stub, existing, matchedOnList && onList)) {
      if (matchedOnList && onList && existing) {
        cachedSpotlightRows.push(existingRowToUpsert(existing, syncedAt));
      } else if (!matchedOnList && existing?.is_spotlight) {
        cachedSpotlightRows.push(existingRowToUpsert(existing, syncedAt));
      }
      continue;
    }
    stubsToFetch.push(stub);
  }

  const chunkStubs = stubsToFetch.slice(0, RECIPE_DETAIL_CHUNK_SIZE);
  const uncheckedAfterChunk = stubsToFetch.length - chunkStubs.length;
  const chunkRecipes: NonNullable<Awaited<ReturnType<typeof upsertRecipeRows>>> =
    [];

  try {
    for (
      let i = 0;
      i < chunkStubs.length;
      i += RECIPE_DETAIL_CONCURRENCY
    ) {
      const batch = chunkStubs.slice(i, i + RECIPE_DETAIL_CONCURRENCY);
      const outcomes = await Promise.all(
        batch.map((stub) => loadRecipeDetail(stub)),
      );
      const toUpsert: UpsertKitchenRecipeInput[] = [];
      for (const outcome of outcomes) {
        if (outcome.kind === "spotlight" || outcome.kind === "checked") {
          toUpsert.push(outcome.row);
        }
      }
      if (toUpsert.length > 0) {
        const upserted = await upsertRecipeRows(toUpsert);
        chunkRecipes.push(...upserted);
      }
    }

    if (uncheckedAfterChunk === 0 && cachedSpotlightRows.length > 0) {
      const cached = await upsertRecipeRows(cachedSpotlightRows);
      chunkRecipes.push(...cached);
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : paprikaErrorToString(err, "Sync failed");
    return Response.json({ error: message }, { status: 500 });
  }

  const checkedCount = chunkStubs.length;
  const syncedCount = spotlightUpsertedThisRequest;
  const listSamples = firstNonEmptyCategorySamples(recipeStubs ?? []);
  const sampleCategories =
    listSamples.length > 0 ? listSamples : detailCategorySamples;

  const spotlightRecipes = chunkRecipes.filter((r) => r.is_spotlight);

  console.log("[paprika] sync chunk", {
    syncedCount,
    checkedCount,
    remainingUnchecked: uncheckedAfterChunk,
    matchedCategoryName,
    totalRecipesInAccount,
    matchedStubCount: matched.length,
  });

  return Response.json({
    synced_at: syncedAt,
    syncedCount,
    checkedCount,
    remainingUnchecked: uncheckedAfterChunk,
    matchedCategoryName,
    availableCategories,
    totalRecipesInAccount,
    spotlight_category: matchedCategoryName,
    recipe_count: syncedCount,
    recipes: spotlightRecipes,
    sampleCategories,
  });
}