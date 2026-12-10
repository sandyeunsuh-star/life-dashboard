import { connection } from "next/server";
import { Suspense } from "react";

import { TidyGuildDashboard } from "@/app/tidy-guild/tidy-guild-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { toDateString } from "@/lib/weekly/dates";
import { fetchTidyGuildSnapshot } from "@/lib/supabase/queries/tidy";
import { createServerClientInstance } from "@/lib/supabase/server";
import { getKstMondayDateString } from "@/lib/tidy/kst-week";

export const instant = false;

async function TidyGuildContent() {
  await connection();

  const supabase = await createServerClientInstance();
  const { data, error } = await fetchTidyGuildSnapshot(supabase);

  if (error) {
    throw new Error(formatSupabaseError(error));
  }

  const fallbackNow = new Date();

  return (
    <main className="mx-auto w-full max-w-full overflow-x-hidden px-3 py-6 pb-28 sm:max-w-5xl sm:px-6 sm:py-10">
      <TidyGuildDashboard
        initial={
          data ?? {
            tasks: [],
            categories: [],
            rewards: [],
            pointBalance: 0,
            anytimeClaimCounts: {},
            recentPointWins: [],
            referenceNowIso: fallbackNow.toISOString(),
            todayDateIso: toDateString(fallbackNow),
            weekStart: getKstMondayDateString(fallbackNow),
            weeklySchedule: {},
            habits: [],
          }
        }
      />
    </main>
  );
}

function TidyGuildFallback() {
  return (
    <div className="flex flex-1 items-center justify-center py-24">
      <p className="text-sm text-zinc-500">Loading…</p>
    </div>
  );
}

export default function TidyGuildPage() {
  return (
    <Suspense fallback={<TidyGuildFallback />}>
      <TidyGuildContent />
    </Suspense>
  );
}