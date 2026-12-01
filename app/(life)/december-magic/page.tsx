import { connection } from "next/server";

import { DecemberMagicDashboard } from "@/app/december-magic/december-magic-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchDecemberMagicSnapshot } from "@/lib/supabase/queries/december-magic";
import { createServerClientInstance } from "@/lib/supabase/server";
import { todayLocalDateIso } from "@/lib/tidy/backdate-dates";

export const instant = false;

export default async function DecemberMagicPage() {
  await connection();
  const today = todayLocalDateIso();
  const [yearText, monthText, dayText] = today.split("-");
  const year = Number(yearText);
  const currentMonth = Number(monthText);
  const todayDay = Number(dayText);
  const selectedDay = currentMonth === 12 ? Math.min(todayDay, 31) : 1;
  const supabase = await createServerClientInstance();
  const result = await fetchDecemberMagicSnapshot(supabase, year);

  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }

  return (
    <DecemberMagicDashboard
      year={year}
      initialSelectedDay={selectedDay}
      initialTraditions={result.data?.traditions ?? []}
      initialEntries={result.data?.entries ?? []}
    />
  );
}
