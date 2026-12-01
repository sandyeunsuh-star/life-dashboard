import { connection } from "next/server";
import { Suspense } from "react";

import { TemperatureBlanketDashboard } from "@/app/creative-room/temperature-blanket-dashboard";
import { CreativeRoomWorkspaceTabs } from "@/components/creative-room-workspace-tabs";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  listTemperatureBlanketBands,
  listTemperatureBlanketDays,
} from "@/lib/supabase/queries/temperature-blanket";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

async function TemperatureBlanketContent() {
  await connection();

  const supabase = await createServerClientInstance();
  const [bandsResult, daysResult] = await Promise.all([
    listTemperatureBlanketBands(supabase),
    listTemperatureBlanketDays(supabase),
  ]);
  if (bandsResult.error) {
    throw new Error(formatSupabaseError(bandsResult.error));
  }
  if (daysResult.error) {
    throw new Error(formatSupabaseError(daysResult.error));
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
      <CreativeRoomWorkspaceTabs active="temperature-blanket" />
      <TemperatureBlanketDashboard
        initialBands={bandsResult.data ?? []}
        initialDays={daysResult.data ?? []}
      />
    </main>
  );
}

function TemperatureBlanketFallback() {
  return (
    <div className="flex flex-1 items-center justify-center py-24">
      <p className="text-sm text-zinc-500">Loading…</p>
    </div>
  );
}

export default function TemperatureBlanket2027Page() {
  return (
    <Suspense fallback={<TemperatureBlanketFallback />}>
      <TemperatureBlanketContent />
    </Suspense>
  );
}
