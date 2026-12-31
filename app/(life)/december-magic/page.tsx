import { connection } from "next/server";

import { DecemberMagicDashboard } from "@/app/december-magic/december-magic-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  fetchDecemberMagicSnapshot,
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
  const [result, moviesResult] = await Promise.all([
    fetchDecemberMagicSnapshot(supabase, year),
    listDecemberMagicMovies(supabase, year),
  ]);

  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }
  if (moviesResult.error) {
    throw new Error(formatSupabaseError(moviesResult.error));
  }

  return (
    <DecemberMagicDashboard
      year={year}
      initialSelectedDay={selectedDay}
      initialTraditions={result.data?.traditions ?? []}
      initialEntries={result.data?.entries ?? []}
      initialReflection={result.data?.reflection ?? null}
      initialMovies={moviesResult.data ?? []}
    />
  );
}
