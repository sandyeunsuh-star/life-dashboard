import { connection } from "next/server";

import { AdventuresDashboard } from "@/app/adventures/adventures-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { listAdventures } from "@/lib/supabase/queries/adventures";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function AdventuresPage() {
  await connection();
  const supabase = await createServerClientInstance();
  const result = await listAdventures(supabase);

  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }

  return <AdventuresDashboard initialEntries={result.data ?? []} />;
}
