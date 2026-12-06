import { connection } from "next/server";

import { InventoryDashboard } from "@/app/inventory/inventory-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchInventorySnapshot } from "@/lib/supabase/queries/inventory";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function InventoryPage() {
  await connection();
  const supabase = await createServerClientInstance();
  const result = await fetchInventorySnapshot(supabase);
  if (result.error) throw new Error(formatSupabaseError(result.error));
  return (
    <InventoryDashboard
      initialCollections={result.data?.collections ?? []}
      initialItems={result.data?.items ?? []}
    />
  );
}
