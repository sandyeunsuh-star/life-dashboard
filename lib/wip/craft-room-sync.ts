import type { SupabaseClient } from "@supabase/supabase-js";

import type { KnittingPatternRow } from "@/lib/supabase/types/knitting-pattern";
import type { SewingPatternRow } from "@/lib/supabase/types/sewing-pattern";
import type {
  WipCraftSource,
  WipProjectStatus,
} from "@/lib/supabase/types/wip-bench";
import { toDateString } from "@/lib/weekly/dates";

const WIP_SELECT =
  "id, user_id, title, category, status, craft_source, craft_source_id, notes, image_url, finished_at, updated_at";

export function knittingPatternSyncsToWipBench(pattern: Pick<KnittingPatternRow, "status" | "is_wishlist">) {
  if (pattern.is_wishlist) return false;
  return pattern.status === "Cast On / WIP" || pattern.status === "Finished";
}

export function sewingPatternSyncsToWipBench(pattern: Pick<SewingPatternRow, "status" | "is_wishlist">) {
  if (pattern.is_wishlist) return false;
  return pattern.status === "Cut Out / WIP" || pattern.status === "Finished";
}

export function knittingStatusToWip(status: KnittingPatternRow["status"]): WipProjectStatus {
  if (status === "Finished") return "finished";
  return "active";
}

export function sewingStatusToWip(status: SewingPatternRow["status"]): WipProjectStatus {
  if (status === "Finished") return "finished";
  return "active";
}

export function wipStatusToKnitting(status: WipProjectStatus): KnittingPatternRow["status"] {
  if (status === "finished") return "Finished";
  if (status === "active" || status === "paused") return "Cast On / WIP";
  return "In Queue";
}

export function wipStatusToSewing(status: WipProjectStatus): SewingPatternRow["status"] {
  if (status === "finished") return "Finished";
  if (status === "active" || status === "paused") return "Cut Out / WIP";
  return "In Queue";
}

export function craftSourceBadgeLabel(source: WipCraftSource): string {
  return source === "knitting_nook" ? "Knitting Nook" : "Sewing Corner";
}

function knittingCategory(pattern: KnittingPatternRow) {
  return pattern.category?.trim() || "Knitting & Crochet";
}

function sewingCategory(pattern: SewingPatternRow) {
  return pattern.category?.trim() || "Sewing";
}

async function deleteCraftWip(
  supabase: SupabaseClient,
  userId: string,
  source: WipCraftSource,
  sourceId: string,
) {
  await supabase
    .from("wip_projects")
    .delete()
    .eq("user_id", userId)
    .eq("craft_source", source)
    .eq("craft_source_id", sourceId);
}

export async function syncKnittingPatternToWipBench(
  supabase: SupabaseClient,
  pattern: KnittingPatternRow,
  imageUrl?: string | null,
) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { data: null, error: new Error("Authentication required.") };

  if (!knittingPatternSyncsToWipBench(pattern)) {
    await deleteCraftWip(supabase, user.id, "knitting_nook", pattern.id);
    return { data: null, error: null };
  }

  const status = knittingStatusToWip(pattern.status);
  const payload = {
    user_id: user.id,
    title: pattern.title.trim(),
    category: knittingCategory(pattern),
    status,
    notes: pattern.notes,
    image_url: imageUrl?.trim() || null,
    craft_source: "knitting_nook" as const,
    craft_source_id: pattern.id,
    finished_at: status === "finished" ? toDateString(new Date()) : null,
    updated_at: new Date().toISOString(),
  };

  const existing = await supabase
    .from("wip_projects")
    .select("id, is_featured_in_currents")
    .eq("user_id", user.id)
    .eq("craft_source", "knitting_nook")
    .eq("craft_source_id", pattern.id)
    .maybeSingle();

  if (existing.error) return { data: null, error: existing.error };

  if (existing.data?.id) {
    const { data, error } = await supabase
      .from("wip_projects")
      .update({
        ...payload,
        is_featured_in_currents: Boolean(existing.data.is_featured_in_currents),
      })
      .eq("id", existing.data.id)
      .eq("user_id", user.id)
      .select(WIP_SELECT)
      .single();
    return { data, error };
  }

  const { data, error } = await supabase
    .from("wip_projects")
    .insert({
      ...payload,
      next_step: null,
      steps: [],
      tutorial_links: [],
      supplies_needed: pattern.yarn_weight
        ? `Yarn: ${pattern.yarn_weight}${pattern.needle_size ? ` · needles ${pattern.needle_size}` : ""}`
        : null,
      reference_images: [],
      linked_inventory_ids: [],
      is_featured_in_currents: false,
    })
    .select(WIP_SELECT)
    .single();
  return { data, error };
}

export async function syncSewingPatternToWipBench(
  supabase: SupabaseClient,
  pattern: SewingPatternRow,
  imageUrl?: string | null,
) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { data: null, error: new Error("Authentication required.") };

  if (!sewingPatternSyncsToWipBench(pattern)) {
    await deleteCraftWip(supabase, user.id, "sewing_corner", pattern.id);
    return { data: null, error: null };
  }

  const status = sewingStatusToWip(pattern.status);
  const payload = {
    user_id: user.id,
    title: pattern.title.trim(),
    category: sewingCategory(pattern),
    status,
    notes: pattern.notes,
    image_url: imageUrl?.trim() || null,
    craft_source: "sewing_corner" as const,
    craft_source_id: pattern.id,
    finished_at: status === "finished" ? toDateString(new Date()) : null,
    updated_at: new Date().toISOString(),
  };

  const existing = await supabase
    .from("wip_projects")
    .select("id, is_featured_in_currents")
    .eq("user_id", user.id)
    .eq("craft_source", "sewing_corner")
    .eq("craft_source_id", pattern.id)
    .maybeSingle();

  if (existing.error) return { data: null, error: existing.error };

  if (existing.data?.id) {
    const { data, error } = await supabase
      .from("wip_projects")
      .update({
        ...payload,
        is_featured_in_currents: Boolean(existing.data.is_featured_in_currents),
      })
      .eq("id", existing.data.id)
      .eq("user_id", user.id)
      .select(WIP_SELECT)
      .single();
    return { data, error };
  }

  const { data, error } = await supabase
    .from("wip_projects")
    .insert({
      ...payload,
      next_step: null,
      steps: [],
      tutorial_links: [],
      supplies_needed: pattern.fabric_type
        ? `Fabric: ${pattern.fabric_type}`
        : pattern.fabric_recs,
      reference_images: [],
      linked_inventory_ids: [],
      is_featured_in_currents: false,
    })
    .select(WIP_SELECT)
    .single();
  return { data, error };
}

export async function syncWipProjectToCraftRoom(
  supabase: SupabaseClient,
  project: {
    craft_source: WipCraftSource | null;
    craft_source_id: string | null;
    title: string;
    status: WipProjectStatus;
    notes: string | null;
    finished_at: string | null;
  },
) {
  if (!project.craft_source || !project.craft_source_id) {
    return { error: null };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: new Error("Authentication required.") };

  if (project.craft_source === "knitting_nook") {
    const status = wipStatusToKnitting(project.status);
    const { error } = await supabase
      .from("knitting_patterns")
      .update({
        title: project.title.trim(),
        status,
        notes: project.notes,
        updated_at: new Date().toISOString(),
      })
      .eq("id", project.craft_source_id)
      .eq("user_id", user.id);
    return { error };
  }

  const status = wipStatusToSewing(project.status);
  const { error } = await supabase
    .from("sewing_patterns")
    .update({
      title: project.title.trim(),
      status,
      notes: project.notes,
      updated_at: new Date().toISOString(),
    })
    .eq("id", project.craft_source_id)
    .eq("user_id", user.id);
  return { error };
}

export async function reconcileCraftRoomWipProjects(supabase: SupabaseClient) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: null };

  const [knittingResult, sewingResult] = await Promise.all([
    supabase
      .from("knitting_patterns")
      .select("id, user_id, title, designer, category, status, yarn_weight, needle_size, notes, cover_path, is_wishlist")
      .eq("user_id", user.id),
    supabase
      .from("sewing_patterns")
      .select("id, user_id, title, designer, category, status, fabric_type, fabric_recs, notes, cover_path, is_wishlist")
      .eq("user_id", user.id),
  ]);

  if (knittingResult.error) return { error: knittingResult.error };
  if (sewingResult.error) return { error: sewingResult.error };

  for (const row of knittingResult.data ?? []) {
  const pattern = row as KnittingPatternRow;
    await syncKnittingPatternToWipBench(supabase, pattern, null);
  }
  for (const row of sewingResult.data ?? []) {
    const pattern = row as SewingPatternRow;
    await syncSewingPatternToWipBench(supabase, pattern, null);
  }

  return { error: null };
}

export async function getWipProjectIdForCraftSource(
  supabase: SupabaseClient,
  source: WipCraftSource,
  sourceId: string,
) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { data: null, error: new Error("Authentication required.") };

  const { data, error } = await supabase
    .from("wip_projects")
    .select("id")
    .eq("user_id", user.id)
    .eq("craft_source", source)
    .eq("craft_source_id", sourceId)
    .maybeSingle();
  return { data: data?.id ?? null, error };
}