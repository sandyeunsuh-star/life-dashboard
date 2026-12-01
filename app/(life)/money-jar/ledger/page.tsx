import { connection } from "next/server";

import { LedgerDashboard } from "@/app/money-jar/ledger-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { fetchLedgerSnapshot } from "@/lib/supabase/queries/ledger";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function LedgerPage() {
  await connection();

  const supabase = await createServerClientInstance();
  const { data, error } = await fetchLedgerSnapshot(supabase);

  if (error) {
    throw new Error(formatSupabaseError(error));
  }

  return (
    <LedgerDashboard
      initial={
        data ?? {
          anchor: null,
          groups: [],
          items: [],
          entries: [],
          wins: [],
        }
      }
      initialMonth={new Date().toISOString().slice(0, 7)}
    />
  );
}
