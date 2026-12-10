import { connection } from "next/server";

import { HomeLabDashboard } from "@/app/home-lab/home-lab-dashboard";
import { fetchHomeLabItems } from "@/lib/supabase/queries/home-lab";
import { fetchTidyGuildSnapshot } from "@/lib/supabase/queries/tidy";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function HomeLabPage() {
  await connection();
  const supabase = await createServerClientInstance();
  const [itemsResult, tidyResult] = await Promise.all([
    fetchHomeLabItems(supabase),
    fetchTidyGuildSnapshot(supabase),
  ]);

  return (
    <HomeLabDashboard
      initialItems={itemsResult.data ?? []}
      initialCategories={tidyResult.data?.categories ?? []}
    />
  );
}
