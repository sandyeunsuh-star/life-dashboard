import { connection } from "next/server";

import { MemoriesDashboard } from "@/components/memories/memories-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchMemoriesSnapshot } from "@/lib/supabase/queries/memories";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function MemoriesPage() {
  await connection();
  const supabase = await createServerClientInstance();
  const result = await fetchMemoriesSnapshot(supabase);

  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }

  return (
    <MemoriesDashboard
      initial={result.data ?? { memories: [], tags: [] }}
    />
  );
}