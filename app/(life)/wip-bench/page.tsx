import { connection } from "next/server";

import { WipBenchDashboard } from "@/app/wip-bench/wip-bench-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchInventorySnapshot } from "@/lib/supabase/queries/inventory";
import { listWipProjects } from "@/lib/supabase/queries/wip-bench";
import { reconcileCraftRoomWipProjects } from "@/lib/wip/craft-room-sync";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function WipBenchPage() {
  await connection();
  const supabase = await createServerClientInstance();
  const [, projectsResult, inventoryResult] = await Promise.all([
    reconcileCraftRoomWipProjects(supabase),
    listWipProjects(supabase),
    fetchInventorySnapshot(supabase),
  ]);
  if (projectsResult.error) {
    throw new Error(formatSupabaseError(projectsResult.error));
  }
  if (inventoryResult.error) {
    throw new Error(formatSupabaseError(inventoryResult.error));
  }
  return (
    <WipBenchDashboard
      initialProjects={projectsResult.data ?? []}
      initialInventoryCollections={inventoryResult.data?.collections ?? []}
      initialInventoryItems={inventoryResult.data?.items ?? []}
    />
  );
}
