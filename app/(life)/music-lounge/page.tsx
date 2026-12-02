import { connection } from "next/server";

import { MusicLoungeDashboard } from "@/app/music-lounge/music-lounge-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchMusicLoungeSnapshot } from "@/lib/supabase/queries/music-lounge";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function MusicLoungePage() {
  await connection();
  const supabase = await createServerClientInstance();
  const result = await fetchMusicLoungeSnapshot(supabase);
  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }
  return (
    <MusicLoungeDashboard initial={result.data ?? { records: [] }} />
  );
}
