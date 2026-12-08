import { connection } from "next/server";

import { WatchListDashboard } from "@/app/watch-list/watch-list-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchWatchListSnapshot } from "@/lib/supabase/queries/watch-list";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function WatchListPage() {
  await connection();

  const supabase = await createServerClientInstance();
  const result = await fetchWatchListSnapshot(supabase);
  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }

  return <WatchListDashboard initial={result.data ?? { items: [] }} />;
}
