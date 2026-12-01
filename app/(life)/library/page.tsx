import { connection } from "next/server";

import { LibraryDashboard } from "@/app/library/library-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchLibrarySnapshot } from "@/lib/supabase/queries/library";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function LibraryPage() {
  await connection();

  const supabase = await createServerClientInstance();
  const result = await fetchLibrarySnapshot(supabase);

  if (result.error) {
    throw new Error(formatSupabaseError(result.error));
  }

  return <LibraryDashboard initial={result.data ?? { books: [] }} />;
}
