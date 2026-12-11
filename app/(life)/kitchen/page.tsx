import { connection } from "next/server";

import { KitchenClient } from "@/components/kitchen/kitchen-client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchKitchenSnapshot } from "@/lib/supabase/queries/kitchen";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function KitchenPage() {
  await connection();
  const supabase = await createServerClientInstance();
  const result = await fetchKitchenSnapshot(supabase);
  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }
  return (
    <KitchenClient
      initial={
        result.data ?? {
          pantryItems: [],
          recipes: [],
          lastSyncedAt: null,
        }
      }
    />
  );
}