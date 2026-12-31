import { connection } from "next/server";

import { FeedDashboard } from "@/components/feed/feed-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchLifeFeedSnapshot } from "@/lib/supabase/queries/feed";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function FeedPage() {
  await connection();
  const supabase = await createServerClientInstance();
  const result = await fetchLifeFeedSnapshot(supabase);

  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }

  return (
    <FeedDashboard initial={result.data ?? { threads: [] }} />
  );
}