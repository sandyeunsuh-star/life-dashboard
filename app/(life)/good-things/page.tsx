import { connection } from "next/server";

import { GoodThingsDashboard } from "@/components/good-things/good-things-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchGoodThingsSnapshot } from "@/lib/supabase/queries/good-things";
import { createServerClientInstance } from "@/lib/supabase/server";
import { todayLocalDateIso } from "@/lib/tidy/backdate-dates";

export const instant = false;

export default async function GoodThingsPage() {
  await connection();
  const supabase = await createServerClientInstance();
  const result = await fetchGoodThingsSnapshot(supabase);

  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }

  return (
    <GoodThingsDashboard
      initialEntries={result.data ?? []}
      todayDate={todayLocalDateIso()}
    />
  );
}