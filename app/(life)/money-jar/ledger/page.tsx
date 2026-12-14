import { connection } from "next/server";

import { LedgerDashboard } from "@/app/money-jar/ledger-dashboard";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  fetchLedgerPayoffSnapshot,
  fetchLedgerSnapshot,
} from "@/lib/supabase/queries/ledger";
import { createServerClientInstance } from "@/lib/supabase/server";

export const instant = false;

export default async function LedgerPage() {
  await connection();

  const supabase = await createServerClientInstance();
  const [ledgerResult, payoffResult] = await Promise.all([
    fetchLedgerSnapshot(supabase),
    fetchLedgerPayoffSnapshot(supabase),
  ]);

  if (ledgerResult.error) {
    throw new Error(formatSupabaseError(ledgerResult.error));
  }
  if (payoffResult.error) {
    throw new Error(formatSupabaseError(payoffResult.error));
  }

  return (
    <LedgerDashboard
      initial={
        ledgerResult.data ?? {
          anchor: null,
          groups: [],
          items: [],
          entries: [],
          wins: [],
        }
      }
      initialPayoff={
        payoffResult.data ?? {
          loans: [],
          milestones: [],
          payments: [],
        }
      }
      initialMonth={new Date().toISOString().slice(0, 7)}
    />
  );
}
