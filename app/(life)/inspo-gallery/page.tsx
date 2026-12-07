import { connection } from "next/server";

import { InspoGalleryDashboard } from "@/app/inspo-gallery/inspo-gallery-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { listInspoItems } from "@/lib/supabase/queries/inspo-gallery";
import { listWipProjects } from "@/lib/supabase/queries/wip-bench";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function InspoGalleryPage() {
  await connection();
  const supabase = await createServerClientInstance();
  const [inspoResult, wipResult] = await Promise.all([
    listInspoItems(supabase),
    listWipProjects(supabase),
  ]);
  if (inspoResult.error) {
    throw new Error(formatSupabaseError(inspoResult.error));
  }
  if (wipResult.error) {
    throw new Error(formatSupabaseError(wipResult.error));
  }
  return (
    <InspoGalleryDashboard
      initialItems={inspoResult.data ?? []}
      initialProjects={wipResult.data ?? []}
    />
  );
}
