import { connection } from "next/server";

import { GratitudeDashboard } from "@/app/gratitude/gratitude-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchGratitudeSnapshot } from "@/lib/supabase/queries/gratitude";
import { createServerClientInstance } from "@/lib/supabase/server";
import { todayLocalDateIso } from "@/lib/tidy/backdate-dates";

export const instant = false;

export default async function GratitudePage() {
  await connection();
  const supabase = await createServerClientInstance();
  const result = await fetchGratitudeSnapshot(supabase);

  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }

  return (
    <GratitudeDashboard
      initial={
        result.data ?? {
          entries: [],
          todayEntry: null,
          todayDate: todayLocalDateIso(),
          randomMemory: null,
        }
      }
    />
  );
}
