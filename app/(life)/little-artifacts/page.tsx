import { connection } from "next/server";

import { LittleArtifactsDashboard } from "@/app/little-artifacts/little-artifacts-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { listLittleArtifacts } from "@/lib/supabase/queries/little-artifacts";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export default async function LittleArtifactsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string | string[] }>;
}) {
  await connection();
  const [{ date }, supabase] = await Promise.all([
    searchParams,
    createServerClientInstance(),
  ]);
  const result = await listLittleArtifacts(supabase);

  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }

  const initialDate = typeof date === "string" && isValidDate(date) ? date : null;

  return (
    <LittleArtifactsDashboard
      initialArtifacts={result.data ?? []}
      initialDate={initialDate}
    />
  );
}
