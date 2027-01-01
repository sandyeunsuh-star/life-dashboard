import { connection } from "next/server";

import { ElsewhereHereDashboard } from "@/components/elsewhere-here/elsewhere-here-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchWorldTourSnapshot } from "@/lib/supabase/queries/elsewhere-here";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function ElsewhereHerePage() {
  await connection();
  const supabase = await createServerClientInstance();
  const result = await fetchWorldTourSnapshot(supabase);

  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }

  return (
    <ElsewhereHereDashboard
      initialMonths={result.data?.months ?? []}
      initialMemories={result.data?.memories ?? []}
    />
  );
}
