import { connection } from "next/server";
import { Suspense } from "react";

import { SewingCornerDashboard } from "@/app/sewing/sewing-corner-dashboard";
import { CreativeRoomSectionNav } from "@/components/creative-room-section-nav";
import { CreativeRoomWorkspaceTabs } from "@/components/creative-room-workspace-tabs";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchInventorySnapshot } from "@/lib/supabase/queries/inventory";
import {
  listSewingDesigners,
  listSewingPatterns,
} from "@/lib/supabase/queries/sewing-patterns";
import { reconcileCraftRoomWipProjects } from "@/lib/wip/craft-room-sync";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

async function SewingContent() {
  await connection();

  const supabase = await createServerClientInstance();
  const [, patternsResult, designersResult, inventoryResult] = await Promise.all([
    reconcileCraftRoomWipProjects(supabase),
    listSewingPatterns(supabase),
    listSewingDesigners(supabase),
    fetchInventorySnapshot(supabase),
  ]);

  if (patternsResult.error) {
    throw new Error(formatSupabaseError(patternsResult.error));
  }
  if (designersResult.error) {
    throw new Error(formatSupabaseError(designersResult.error));
  }
  if (inventoryResult.error) {
    throw new Error(formatSupabaseError(inventoryResult.error));
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
      <CreativeRoomWorkspaceTabs active="projects" />
      <CreativeRoomSectionNav active="sewing" />
      <SewingCornerDashboard
        initialPatterns={patternsResult.data ?? []}
        designerSuggestions={designersResult.data ?? []}
        initialInventoryCollections={inventoryResult.data?.collections ?? []}
        initialInventoryItems={inventoryResult.data?.items ?? []}
      />
    </main>
  );
}

function SewingFallback() {
  return (
    <div className="flex flex-1 items-center justify-center py-24">
      <p className="text-sm text-zinc-500">Loading…</p>
    </div>
  );
}

export default function SewingCornerPage() {
  return (
    <Suspense fallback={<SewingFallback />}>
      <SewingContent />
    </Suspense>
  );
}