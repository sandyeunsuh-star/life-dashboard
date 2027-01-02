import type {
  AuthError,
  PostgrestError,
  SupabaseClient,
} from "@supabase/supabase-js";

import { currentPeriodYm } from "@/lib/currents/period";
import {
  buildGratitudeMemoryPool,
  pickRandomGratitudeMemory,
} from "@/lib/gratitude/smile-jar";
import { todayLocalDateIso } from "@/lib/tidy/backdate-dates";
import { listDigitalPapersForCurrents } from "@/lib/supabase/queries/currents-papers";
import { listCurrentsEntries } from "@/lib/supabase/queries/currents";
import { getLittleArtifactForDate } from "@/lib/supabase/queries/little-artifacts";
import {
  listTemperatureBlanketBands,
  listTemperatureBlanketDays,
} from "@/lib/supabase/queries/temperature-blanket";
import { getFeaturedWipProject } from "@/lib/supabase/queries/wip-bench";
import { fetchLibrarySnapshot } from "@/lib/supabase/queries/library";
import { fetchCurrentlyWatching } from "@/lib/supabase/queries/watch-list";
import { listGratitudeEntries } from "@/lib/supabase/queries/gratitude";
import { listKnittingPatterns } from "@/lib/supabase/queries/knitting-patterns";
import { fetchTidyGoalProgress } from "@/lib/supabase/queries/tidy-goals";
import { listShipments } from "@/lib/supabase/queries/shipments";
import { getOrCreateUserSettings } from "@/lib/supabase/queries/user-settings";
import { ensureWeekPlanForWeekStart } from "@/lib/supabase/queries/weekly-plans";
import { resolveKnittingCoverUrl } from "@/lib/supabase/storage/pattern-covers";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import type { CurrentsDigitalPaper } from "@/lib/supabase/types/currents-paper";
import type { CurrentsEntryRow } from "@/lib/supabase/types/currents";
import type { WipProject } from "@/lib/supabase/types/wip-bench";
import type { LibraryBook } from "@/lib/supabase/types/library";
import type { CurrentlyWatchingWatchListItem } from "@/lib/supabase/types/watch-list";
import type { GratitudeMemoryPick } from "@/lib/supabase/types/gratitude";
import type { KnittingPatternRow } from "@/lib/supabase/types/knitting-pattern";
import type { ShipmentRow } from "@/lib/supabase/types/shipment";
import type { TidyGoalProgress } from "@/lib/supabase/types/tidy-goals";
import type { UserSettingsRow } from "@/lib/supabase/types/user-settings";
import type { WeeklyPlanRow } from "@/lib/supabase/types/weekly-plan";
import type { LittleArtifactRow } from "@/lib/supabase/types/little-artifacts";
import type {
  TemperatureBlanketBandRow,
  TemperatureBlanketDayRow,
} from "@/lib/supabase/types/temperature-blanket";
import { matchTemperatureBlanketBand } from "@/lib/temperature-blanket";
import type { DayKey } from "@/lib/weekly/constants";
import {
  getMondayOfWeek,
  parseDateString,
  todayDayKey,
  toDateString,
} from "@/lib/weekly/dates";

export type HomeHubVinyl = {
  id: string;
  title: string;
  artist: string;
  cover_url: string | null;
  genre: string | null;
  release_year: number | null;
};

export type HomeHubBlend = {
  id: string;
  title: string;
  recipe: { oil_name: string; drops: number }[];
};

export type HomeHubKnittingPattern = Pick<
  KnittingPatternRow,
  "id" | "title" | "designer" | "yarn_weight" | "needle_size" | "status"
> & {
  cover_url: string | null;
};

export type HomeHubReadingBook = Pick<
  LibraryBook,
  "id" | "title" | "author" | "cover_url"
>;

export type HomeHubWatchingItem = CurrentlyWatchingWatchListItem;

export type HomeHubBlanketEntry = {
  day: TemperatureBlanketDayRow;
  band: TemperatureBlanketBandRow | null;
};

export type HomeHubSnapshot = {
  todayDate: string;
  todayArtifact: LittleArtifactRow | null;
  todayBlanket: HomeHubBlanketEntry | null;
  currentPeriod: string;
  settings: UserSettingsRow;
  plan: WeeklyPlanRow;
  todayDayKey: DayKey;
  tidyProgress: TidyGoalProgress;
  shipments: ShipmentRow[];
  currentsEntries: CurrentsEntryRow[];
  featuredCraftWip: WipProject | null;
  currentlyReading: HomeHubReadingBook[];
  currentlyWatching: HomeHubWatchingItem[];
  spinningRecord: HomeHubVinyl | null;
  ownedRecords: HomeHubVinyl[];
  diffuserBlend: HomeHubBlend | null;
  knittingPattern: HomeHubKnittingPattern | null;
  gratitudeMemoryPool: GratitudeMemoryPick[];
  initialGratitudeMemory: GratitudeMemoryPick | null;
  digitalPapers: CurrentsDigitalPaper[];
  todayPattern: CurrentsDigitalPaper | null;
};

function normalizeBlendRecipe(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as Record<string, unknown>;
    if (
      typeof record.oil_name !== "string" ||
      typeof record.drops !== "number" ||
      !Number.isInteger(record.drops) ||
      record.drops < 1
    ) {
      return [];
    }
    return [{ oil_name: record.oil_name, drops: record.drops }];
  });
}

function dateIndex(date: string, count: number) {
  let hash = 0;
  for (const character of date) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return hash % count;
}

function authPostgrestError(error: Error | null): AuthError | PostgrestError | null {
  return error
    ? ({ message: error.message, code: error.name } as PostgrestError)
    : null;
}

export async function fetchHomeHubSnapshot(
  supabase: SupabaseClient,
): Promise<{
  data: HomeHubSnapshot | null;
  error: AuthError | PostgrestError | null;
}> {
  const { user, error: authError } = await requireAuthUser(supabase);
  if (authError || !user) {
    return { data: null, error: authPostgrestError(authError) };
  }

  const todayDate = todayLocalDateIso();
  const currentPeriod = currentPeriodYm();
  const today = parseDateString(todayDate);
  const weekStart = toDateString(getMondayOfWeek(today));
  const [
    settingsResult,
    planResult,
    tidyResult,
    shipmentsResult,
    currentsResult,
    gratitudeResult,
    papersResult,
    knittingResult,
    vinylResult,
    ownedVinylResult,
    blendsResult,
    featuredWipResult,
    libraryResult,
    watchingResult,
    littleArtifactResult,
    blanketBandsResult,
    blanketDaysResult,
  ] = await Promise.all([
    getOrCreateUserSettings(supabase),
    ensureWeekPlanForWeekStart(supabase, weekStart),
    fetchTidyGoalProgress(supabase),
    listShipments(supabase),
    listCurrentsEntries(supabase),
    listGratitudeEntries(supabase),
    listDigitalPapersForCurrents(supabase),
    listKnittingPatterns(supabase),
    supabase
      .from("music_vinyls")
      .select("id, title, artist, cover_url, genre, release_year")
      .eq("user_id", user.id)
      .eq("is_spinning", true)
      .limit(1)
      .maybeSingle(),
    supabase
      .from("music_vinyls")
      .select("id, title, artist, cover_url, genre, release_year")
      .eq("user_id", user.id)
      .eq("status", "owned")
      .order("created_at", { ascending: false }),
    supabase
      .from("apothecary_blends")
      .select("id, title, recipe, is_active_diffuser, updated_at")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false }),
    getFeaturedWipProject(supabase),
    fetchLibrarySnapshot(supabase),
    fetchCurrentlyWatching(supabase),
    getLittleArtifactForDate(supabase, todayDate),
    listTemperatureBlanketBands(supabase),
    listTemperatureBlanketDays(supabase),
  ]);

  if (settingsResult.error) return { data: null, error: settingsResult.error };
  if (planResult.error) return { data: null, error: authPostgrestError(planResult.error) };
  if (tidyResult.error) return { data: null, error: tidyResult.error };
  if (shipmentsResult.error) return { data: null, error: authPostgrestError(shipmentsResult.error) };
  if (currentsResult.error) return { data: null, error: authPostgrestError(currentsResult.error) };
  if (gratitudeResult.error) return { data: null, error: authPostgrestError(gratitudeResult.error) };
  if (papersResult.error) return { data: null, error: authPostgrestError(papersResult.error) };
  if (knittingResult.error) return { data: null, error: authPostgrestError(knittingResult.error) };
  if (vinylResult.error) return { data: null, error: vinylResult.error };
  if (ownedVinylResult.error) return { data: null, error: ownedVinylResult.error };
  if (blendsResult.error) return { data: null, error: blendsResult.error };
  if (featuredWipResult.error) return { data: null, error: featuredWipResult.error };
  if (libraryResult.error) return { data: null, error: libraryResult.error };
  if (watchingResult.error) return { data: null, error: watchingResult.error };
  if (littleArtifactResult.error) return { data: null, error: littleArtifactResult.error };
  if (blanketBandsResult.error) return { data: null, error: blanketBandsResult.error };
  if (blanketDaysResult.error) return { data: null, error: blanketDaysResult.error };

  if (!settingsResult.data || !planResult.data || !tidyResult.data) {
    return {
      data: null,
      error: {
        message: "The Home Hub could not load its settings or weekly plan.",
        code: "home_hub_data_missing",
      } as PostgrestError,
    };
  }

  const dayKey = todayDayKey(planResult.data.week_start, today);
  if (!dayKey) {
    return {
      data: null,
      error: {
        message: "Today's date is outside the current weekly plan.",
        code: "weekly_plan_date_mismatch",
      } as PostgrestError,
    };
  }

  const blendRows = blendsResult.data ?? [];
  const activeBlend = blendRows.find((blend) => Boolean(blend.is_active_diffuser)) ?? null;
  const patterns = knittingResult.data ?? [];
  const knittingPattern =
    patterns.find((pattern) =>
      /wip|in[\s-]?progress/i.test(String(pattern.status)),
    ) ??
    patterns[0] ??
    null;
  const patternCoverUrl = knittingPattern
    ? await resolveKnittingCoverUrl(supabase, knittingPattern.cover_path)
    : null;
  const gratitudeEntries = gratitudeResult.data ?? [];
  const blanketDays = blanketDaysResult.data ?? [];
  const blanketBands = blanketBandsResult.data ?? [];
  const latestBlanketDay =
    blanketDays.find((day) => day.day_date === todayDate) ??
    [...blanketDays].reverse().find((day) => day.day_date <= todayDate) ??
    null;
  const todayBlanket = latestBlanketDay
    ? {
        day: latestBlanketDay,
        band:
          matchTemperatureBlanketBand(latestBlanketDay.temp_f, blanketBands) ??
          null,
      }
    : null;
  const gratitudeMemoryPool = buildGratitudeMemoryPool(gratitudeEntries, {
    excludeEntryDate: todayDate,
  });
  const digitalPapers = papersResult.data ?? [];
  const todayPattern =
    digitalPapers.length > 0
      ? digitalPapers[dateIndex(todayDate, digitalPapers.length)] ?? null
      : null;

  return {
    data: {
      todayDate,
      todayArtifact: littleArtifactResult.data,
      todayBlanket,
      currentPeriod,
      settings: settingsResult.data,
      plan: planResult.data,
      todayDayKey: dayKey,
      tidyProgress: tidyResult.data,
      shipments: (shipmentsResult.data ?? []).filter(
        (shipment) => !shipment.is_delivered && shipment.status !== "Delivered",
      ),
      currentsEntries: (currentsResult.data ?? []).filter(
        (entry) => entry.period_ym === currentPeriod,
      ),
      featuredCraftWip: featuredWipResult.data,
      currentlyReading: (libraryResult.data?.books ?? [])
        .filter((book) => book.status === "reading")
        .map(({ id, title, author, cover_url }) => ({
          id,
          title,
          author,
          cover_url,
        })),
      currentlyWatching: (watchingResult.data ?? []).map(
        ({ id, title, media_type, platform, season_episode, poster_url }) => ({
          id,
          title,
          media_type,
          platform,
          season_episode,
          poster_url,
        }),
      ),
      spinningRecord: vinylResult.data
        ? {
            id: vinylResult.data.id as string,
            title: vinylResult.data.title as string,
            artist: vinylResult.data.artist as string,
            cover_url: (vinylResult.data.cover_url as string | null) ?? null,
            genre: (vinylResult.data.genre as string | null) ?? null,
            release_year:
              vinylResult.data.release_year == null
                ? null
                : Number(vinylResult.data.release_year),
          }
        : null,
      ownedRecords: (ownedVinylResult.data ?? []).map((record) => ({
        id: record.id as string,
        title: record.title as string,
        artist: record.artist as string,
        cover_url: (record.cover_url as string | null) ?? null,
        genre: (record.genre as string | null) ?? null,
        release_year:
          record.release_year == null ? null : Number(record.release_year),
      })),
      diffuserBlend: activeBlend
        ? {
            id: activeBlend.id as string,
            title: activeBlend.title as string,
            recipe: normalizeBlendRecipe(activeBlend.recipe),
          }
        : null,
      knittingPattern: knittingPattern
        ? {
            id: knittingPattern.id,
            title: knittingPattern.title,
            designer: knittingPattern.designer,
            yarn_weight: knittingPattern.yarn_weight,
            needle_size: knittingPattern.needle_size,
            status: knittingPattern.status,
            cover_url: patternCoverUrl,
          }
        : null,
      gratitudeMemoryPool,
      initialGratitudeMemory: pickRandomGratitudeMemory(gratitudeEntries, {
        excludeEntryDate: todayDate,
      }),
      digitalPapers,
      todayPattern,
    },
    error: null,
  };
}
