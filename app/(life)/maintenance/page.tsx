import { connection } from "next/server";

import { MaintenanceDashboard } from "@/app/maintenance/maintenance-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchManuals } from "@/lib/supabase/queries/manuals";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function MaintenancePage() {
  await connection();
  const supabase = await createServerClientInstance();
  const { data, error } = await fetchManuals(supabase);

  return (
    <MaintenanceDashboard
      initialManuals={data ?? []}
      initialError={error ? formatSupabaseError(error) : null}
    />
  );
}
