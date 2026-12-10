import { connection } from "next/server";

import { ApothecaryDashboard } from "@/app/apothecary/apothecary-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchApothecarySnapshot } from "@/lib/supabase/queries/apothecary";
import { createServerClientInstance } from "@/lib/supabase/server";
import { todayLocalDateIso } from "@/lib/tidy/backdate-dates";

export const instant = false;

export default async function ApothecaryPage() {
  await connection();
  const supabase = await createServerClientInstance();
  const result = await fetchApothecarySnapshot(supabase);
  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }
  return (
    <ApothecaryDashboard
      initial={
        result.data ?? {
          oils: [],
          blends: [],
          oilDiffuseStats: {},
          blendDiffuseCounts: {},
          recentDiffuseLogs: [],
          ritualLoggedToday: false,
          todayDate: todayLocalDateIso(),
        }
      }
    />
  );
}
