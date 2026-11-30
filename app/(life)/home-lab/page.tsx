import { connection } from "next/server";

import { HomeLabDashboard } from "@/app/home-lab/home-lab-dashboard";
import { fetchHomeLabItems } from "@/lib/supabase/queries/home-lab";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function HomeLabPage() {
  await connection();
  const supabase = await createServerClientInstance();
  const { data } = await fetchHomeLabItems(supabase);

  return <HomeLabDashboard initialItems={data ?? []} />;
}
