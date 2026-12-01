import { connection } from "next/server";
import { Suspense } from "react";

import { NaturalDyeDashboard } from "@/app/creative-room/natural-dye-dashboard";
import { CreativeRoomWorkspaceTabs } from "@/components/creative-room-workspace-tabs";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { listNaturalDyeBatches } from "@/lib/supabase/queries/natural-dye";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

async function NaturalDyeContent() {
  await connection();

  const supabase = await createServerClientInstance();
  const { data: batches, error } = await listNaturalDyeBatches(supabase);
  if (error) {
    throw new Error(formatSupabaseError(error));
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
      <CreativeRoomWorkspaceTabs active="natural-dye" />
      <NaturalDyeDashboard initialBatches={batches ?? []} />
    </main>
  );
}

function NaturalDyeFallback() {
  return (
    <div className="flex flex-1 items-center justify-center py-24">
      <p className="text-sm text-zinc-500">Loading…</p>
    </div>
  );
}

export default function NaturalDyeStudioPage() {
  return (
    <Suspense fallback={<NaturalDyeFallback />}>
      <NaturalDyeContent />
    </Suspense>
  );
}
