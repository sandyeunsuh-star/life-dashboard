import { connection } from "next/server";
import { Suspense } from "react";

import { CollectionsDashboard } from "@/app/collections-dashboard";
import { CreativeRoomSectionNav } from "@/components/creative-room-section-nav";
import { CreativeRoomWorkspaceTabs } from "@/components/creative-room-workspace-tabs";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { listCollectionsForDashboard } from "@/lib/supabase/queries/collections";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

async function CreativeRoomContent() {
  await connection();

  const supabase = await createServerClientInstance();
  const { data: collections, error } =
    await listCollectionsForDashboard(supabase);

  if (error) {
    throw new Error(formatSupabaseError(error));
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
      <CreativeRoomWorkspaceTabs active="projects" />
      <CreativeRoomSectionNav active="collections" />
      <CollectionsDashboard collections={collections ?? []} />
    </main>
  );
}

function CreativeRoomFallback() {
  return (
    <div className="flex flex-1 items-center justify-center py-24">
      <p className="text-sm text-zinc-500">Loading…</p>
    </div>
  );
}

export default function CreativeRoomPage() {
  return (
    <Suspense fallback={<CreativeRoomFallback />}>
      <CreativeRoomContent />
    </Suspense>
  );
}
