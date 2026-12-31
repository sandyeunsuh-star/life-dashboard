import { connection } from "next/server";

import { HighlightsDashboard } from "@/components/highlights/highlights-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  fetchHighlightsEditionSnapshot,
  fetchHighlightsListSnapshot,
} from "@/lib/supabase/queries/highlights";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function HighlightsPage() {
  await connection();
  const supabase = await createServerClientInstance();

  const listResult = await fetchHighlightsListSnapshot(supabase);
  if (listResult.error) {
    throw new Error(formatSupabaseError(listResult.error));
  }

  const activeId = listResult.data?.activeEditionId;
  if (!activeId) {
    return (
      <HighlightsDashboard
        initialEditions={[]}
        initialSnapshot={null}
      />
    );
  }

  const editionResult = await fetchHighlightsEditionSnapshot(supabase, activeId);
  if (editionResult.error) {
    throw new Error(formatSupabaseError(editionResult.error));
  }

  return (
    <HighlightsDashboard
      initialEditions={listResult.data?.editions ?? []}
      initialSnapshot={editionResult.data}
    />
  );
}