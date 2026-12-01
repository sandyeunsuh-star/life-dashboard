import { connection } from "next/server";

import { GoalsDashboard } from "@/app/goals/goals-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchGoalSnapshot } from "@/lib/supabase/queries/goals";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function GoalsPage() {
  await connection();

  const supabase = await createServerClientInstance();
  const result = await fetchGoalSnapshot(supabase, 2027);

  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }

  return (
    <GoalsDashboard
      initial={
        result.data ?? {
          year: 2027,
          yearPlaque: null,
          goals: [],
        }
      }
    />
  );
}
