import { connection } from "next/server";

import { WipBenchDashboard } from "@/app/wip-bench/wip-bench-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { listWipProjects } from "@/lib/supabase/queries/wip-bench";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function WipBenchPage() {
  await connection();
  const supabase = await createServerClientInstance();
  const result = await listWipProjects(supabase);
  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }
  return <WipBenchDashboard initialProjects={result.data ?? []} />;
}
