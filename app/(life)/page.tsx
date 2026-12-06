import { connection } from "next/server";
import { Suspense } from "react";

import { HomeHubDashboard } from "@/app/home-hub/home-hub-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchHomeHubSnapshot } from "@/lib/supabase/queries/home-hub";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

async function HomeContent() {
  // Cache Components reject `dynamic` and `revalidate` route configs.
  await connection();
  const supabase = await createServerClientInstance();
  const result = await fetchHomeHubSnapshot(supabase);
  if (result.error || !result.data) {
    throw new Error(
      formatSupabaseError(
        result.error ?? "The Home Hub could not load its data.",
      ),
    );
  }
  return <HomeHubDashboard initial={result.data} />;
}

function HomeFallback() {
  return (
    <div className="flex flex-1 items-center justify-center py-24">
      <p className="text-sm text-stone-500">Loading your home…</p>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <HomeContent />
    </Suspense>
  );
}