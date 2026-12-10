import type { SupabaseClient } from "@supabase/supabase-js";

import { replaceWipProjectSupplies } from "@/lib/supabase/queries/wip-supplies";
import type { KnittingPatternRow } from "@/lib/supabase/types/knitting-pattern";
import type { SewingPatternRow } from "@/lib/supabase/types/sewing-pattern";
import type { WipProjectSupplyInput } from "@/lib/supabase/types/wip-bench";
import {
  getWipProjectIdForCraftSource,
  syncKnittingPatternToWipBench,
  syncSewingPatternToWipBench,
} from "@/lib/wip/craft-room-sync";

export async function persistKnittingPatternBench(
  supabase: SupabaseClient,
  pattern: KnittingPatternRow,
  coverUrl: string | null,
  supplies: WipProjectSupplyInput[],
) {
  const syncResult = await syncKnittingPatternToWipBench(supabase, pattern, coverUrl);
  if (syncResult.error) return { error: syncResult.error };
  const wipResult = await getWipProjectIdForCraftSource(
    supabase,
    "knitting_nook",
    pattern.id,
  );
  if (wipResult.error) return { error: wipResult.error };
  if (!wipResult.data) return { error: null };
  const supplyResult = await replaceWipProjectSupplies(
    supabase,
    wipResult.data,
    supplies,
  );
  return { error: supplyResult.error };
}

export async function persistSewingPatternBench(
  supabase: SupabaseClient,
  pattern: SewingPatternRow,
  coverUrl: string | null,
  supplies: WipProjectSupplyInput[],
) {
  const syncResult = await syncSewingPatternToWipBench(supabase, pattern, coverUrl);
  if (syncResult.error) return { error: syncResult.error };
  const wipResult = await getWipProjectIdForCraftSource(
    supabase,
    "sewing_corner",
    pattern.id,
  );
  if (wipResult.error) return { error: wipResult.error };
  if (!wipResult.data) return { error: null };
  const supplyResult = await replaceWipProjectSupplies(
    supabase,
    wipResult.data,
    supplies,
  );
  return { error: supplyResult.error };
}