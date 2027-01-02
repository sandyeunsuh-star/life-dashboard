import { connection } from "next/server";

import { DecemberMagicDashboard } from "@/app/december-magic/december-magic-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  fetchDecemberMagicSnapshot,
  listDecemberMagicYears,
  listDecemberMagicMovies,
} from "@/lib/supabase/queries/december-magic";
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
  const yearsResult = await listDecemberMagicYears(supabase);
  if (yearsResult.error) {
    throw new Error(formatSupabaseError(yearsResult.error));
  }

  const savedYears = yearsResult.data ?? [];
  const priorSavedYears = savedYears.filter((savedYear) => savedYear < year);
  const selectedYear =
    currentMonth === 12
      ? year
      : priorSavedYears.at(-1) ?? year - 1;
  const yearOptions = [...new Set([2026, ...savedYears, year, year + 1])].sort(
    (a, b) => a - b,
  );
  const [result, moviesResult] = await Promise.all([
    fetchDecemberMagicSnapshot(supabase, selectedYear),
    listDecemberMagicMovies(supabase, selectedYear),
  ]);

  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }
  if (moviesResult.error) {
    throw new Error(formatSupabaseError(moviesResult.error));
  }

  return (
    <DecemberMagicDashboard
      year={selectedYear}
      yearOptions={yearOptions}
      initialSelectedDay={selectedDay}
      initialTraditions={result.data?.traditions ?? []}
      initialEntries={result.data?.entries ?? []}
      initialReflection={result.data?.reflection ?? null}
      initialMovies={moviesResult.data ?? []}
    />
  );
}
