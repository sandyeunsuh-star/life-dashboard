import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { logSupabaseError } from "@/lib/supabase/errors";
import { requireAuthUser } from "@/lib/supabase/require-auth-user";
import { replaceWipProjectSupplies } from "@/lib/supabase/queries/wip-supplies";
import type {
  WipProject,
  WipProjectInput,
  WipProjectStatus,
} from "@/lib/supabase/types/wip-bench";
import { syncWipProjectToCraftRoom } from "@/lib/wip/craft-room-sync";
import { toDateString } from "@/lib/weekly/dates";

const SELECT =
  "id, user_id, title, category, status, next_step, steps, tutorial_links, supplies_needed, notes, reflection_notes, image_url, reference_images, linked_inventory_ids, craft_source, craft_source_id, is_featured_in_currents, finished_at, created_at, updated_at";

function authError(error: Error | null): PostgrestError | null {
  return error
    ? ({ message: error.message, code: error.name } as PostgrestError)
    : null;
}

function normalizeProject(row: Record<string, unknown>): WipProject {
  const steps = Array.isArray(row.steps)
    ? row.steps.filter(
        (step): step is { id: string; text: string; checked: boolean } =>
          Boolean(
            step &&
              typeof step === "object" &&
              "id" in step &&
              typeof step.id === "string" &&
              "text" in step &&
              typeof step.text === "string",
          ),
      ).map((step) => ({
        id: step.id,
        text: step.text,
        checked: Boolean(step.checked),
      }))
    : [];
  const tutorialLinks = Array.isArray(row.tutorial_links)
    ? row.tutorial_links.filter(
        (link): link is { id: string; label: string; url: string } =>
          Boolean(
            link &&
              typeof link === "object" &&
              "id" in link &&
              typeof link.id === "string" &&
              "label" in link &&
              typeof link.label === "string" &&
              "url" in link &&
              typeof link.url === "string",
          ),
      )
    : [];
  const status =
    row.status === "paused" || row.status === "idea" || row.status === "finished"
      ? row.status
      : "active";
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    title: String(row.title ?? ""),
    category: String(row.category ?? ""),
    status,
    next_step: typeof row.next_step === "string" ? row.next_step : null,
    steps,
    tutorial_links: tutorialLinks,
    supplies_needed:
      typeof row.supplies_needed === "string" ? row.supplies_needed : null,
    notes: typeof row.notes === "string" ? row.notes : null,
    reflection_notes:
      typeof row.reflection_notes === "string" ? row.reflection_notes : null,
    image_url: typeof row.image_url === "string" ? row.image_url : null,
    reference_images: Array.isArray(row.reference_images)
      ? row.reference_images.filter(
          (image): image is string => typeof image === "string",
        )
      : [],
    linked_inventory_ids: Array.isArray(row.linked_inventory_ids)
      ? row.linked_inventory_ids.filter(
          (id): id is string => typeof id === "string",
        )
      : [],
    linked_supplies: [],
    craft_source:
      row.craft_source === "knitting_nook" || row.craft_source === "sewing_corner"
        ? row.craft_source
        : null,
    craft_source_id:
      typeof row.craft_source_id === "string" ? row.craft_source_id : null,
    is_featured_in_currents: Boolean(row.is_featured_in_currents),
    finished_at: typeof row.finished_at === "string" ? row.finished_at : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function report(action: string, error: PostgrestError) {
  logSupabaseError(action, error);
  return { data: null, error };
}

async function attachSuppliesToProjects(
  supabase: SupabaseClient,
  userId: string,
  projects: WipProject[],
) {
  if (!projects.length) return projects;
  const { data: supplyRows, error } = await supabase
    .from("wip_project_supplies")
    .select("id, wip_project_id, inventory_item_id, quantity_used, deducted_from_inventory")
    .eq("user_id", userId);
  if (error) {
    logSupabaseError("attachSuppliesToProjects", error);
    return projects;
  }
  const byProject = new Map<string, WipProject["linked_supplies"]>();
  for (const row of supplyRows ?? []) {
    const projectId = String((row as { wip_project_id: string }).wip_project_id);
    const list = byProject.get(projectId) ?? [];
    list.push({
      id: String((row as { id: string }).id),
      inventory_item_id: String((row as { inventory_item_id: string }).inventory_item_id),
      quantity_used: Number((row as { quantity_used: number }).quantity_used) || 1,
      deducted_from_inventory: Boolean(
        (row as { deducted_from_inventory: boolean }).deducted_from_inventory,
      ),
    });
    byProject.set(projectId, list);
  }
  return projects.map((project) => {
    const linkedSupplies = byProject.get(project.id) ?? [];
    const linkedIds = linkedSupplies.length
      ? linkedSupplies.map((entry) => entry.inventory_item_id)
      : project.linked_inventory_ids;
    return {
      ...project,
      linked_supplies: linkedSupplies,
      linked_inventory_ids: linkedIds,
    };
  });
}

export async function listWipProjects(supabase: SupabaseClient) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) {
    return { data: null, error: authError(userError) };
  }

  const { data, error } = await supabase
    .from("wip_projects")
    .select(SELECT)
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });
  if (error) return report("listWipProjects", error);
  const projects = (data ?? []).map((row) =>
    normalizeProject(row as Record<string, unknown>),
  );
  return {
    data: await attachSuppliesToProjects(supabase, user.id, projects),
    error: null,
  };
}

export async function saveWipProject(
  supabase: SupabaseClient,
  input: WipProjectInput,
  id?: string,
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) {
    return { data: null, error: authError(userError) };
  }
  if (!input.title.trim() || !input.category.trim()) {
    return {
      data: null,
      error: {
        message: "Project title and category are required.",
        code: "validation_error",
      } as PostgrestError,
    };
  }
  if (input.status === "finished" && !input.finished_at) {
    return {
      data: null,
      error: {
        message: "Finished date is required for completed projects.",
        code: "validation_error",
      } as PostgrestError,
    };
  }
  const supplyInput = input.linked_supplies.length
    ? input.linked_supplies
    : input.linked_inventory_ids.map((inventoryItemId) => ({
        inventory_item_id: inventoryItemId,
        quantity_used: 1,
      }));
  const linkedInventoryIds = [
    ...new Set(supplyInput.map((entry) => entry.inventory_item_id)),
  ];
  const payload = {
    user_id: user.id,
    title: input.title.trim(),
    category: input.category.trim(),
    status: input.status,
    next_step: input.next_step?.trim() || null,
    steps: input.steps
      .filter((step) => step.text.trim())
      .map((step) => ({ ...step, text: step.text.trim() })),
    tutorial_links: input.tutorial_links
      .filter((link) => link.label.trim() && link.url.trim())
      .map((link) => ({
        ...link,
        label: link.label.trim(),
        url: link.url.trim(),
      })),
    supplies_needed: input.supplies_needed?.trim() || null,
    notes: input.notes?.trim() || null,
    reflection_notes: input.reflection_notes?.trim() || null,
    image_url: input.image_url?.trim() || null,
    reference_images: [...new Set(
      input.reference_images.map((image) => image.trim()).filter(Boolean),
    )],
    linked_inventory_ids: linkedInventoryIds,
    is_featured_in_currents: input.is_featured_in_currents,
    finished_at: input.status === "finished" ? input.finished_at || null : null,
    updated_at: new Date().toISOString(),
  };
  const query = id
    ? supabase.from("wip_projects").update(payload).eq("id", id).eq("user_id", user.id)
    : supabase.from("wip_projects").insert(payload);
  const { data, error } = await query.select(SELECT).single();
  if (error) return report("saveWipProject", error);
  const saved = normalizeProject(data as Record<string, unknown>);
  const supplyResult = await replaceWipProjectSupplies(
    supabase,
    saved.id,
    supplyInput,
  );
  if (supplyResult.error || !supplyResult.data) {
    return {
      data: null,
      error: supplyResult.error ?? ({
        message: "Could not save linked supplies.",
        code: "validation_error",
      } as PostgrestError),
    };
  }
  const withSupplies: WipProject = {
    ...saved,
    linked_supplies: supplyResult.data,
    linked_inventory_ids: supplyResult.data.map((entry) => entry.inventory_item_id),
  };
  await syncWipProjectToCraftRoom(supabase, withSupplies);
  return {
    data: withSupplies,
    error: null,
  };
}

export async function setWipProjectStatus(
  supabase: SupabaseClient,
  id: string,
  status: WipProjectStatus,
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) {
    return { data: null, error: authError(userError) };
  }
  const { data, error } = await supabase
    .from("wip_projects")
    .update({
      status,
      ...(status === "active" ? {} : { is_featured_in_currents: false }),
      finished_at: status === "finished" ? toDateString(new Date()) : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(SELECT)
    .single();
  if (error) return report("setWipProjectStatus", error);
  const updated = normalizeProject(data as Record<string, unknown>);
  const [withSupplies] = await attachSuppliesToProjects(supabase, user.id, [updated]);
  await syncWipProjectToCraftRoom(supabase, withSupplies);
  return {
    data: withSupplies,
    error: null,
  };
}

async function getWipProjectById(
  supabase: SupabaseClient,
  userId: string,
  projectId: string,
) {
  const { data, error } = await supabase
    .from("wip_projects")
    .select(SELECT)
    .eq("id", projectId)
    .eq("user_id", userId)
    .single();
  if (error) return report("getWipProjectById", error);
  return {
    data: normalizeProject(data as Record<string, unknown>),
    error: null,
  };
}

export async function getFeaturedWipProject(supabase: SupabaseClient) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };
  const { data, error } = await supabase
    .from("wip_projects")
    .select(SELECT)
    .eq("user_id", user.id)
    .eq("is_featured_in_currents", true)
    .maybeSingle();
  if (error) return report("getFeaturedWipProject", error);
  return {
    data: data ? normalizeProject(data as Record<string, unknown>) : null,
    error: null,
  };
}

export async function setWipProjectFeaturedInCurrents(
  supabase: SupabaseClient,
  id: string,
  isFeatured: boolean,
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };
  const { data: resultId, error } = await supabase.rpc(
    "set_wip_project_featured_in_currents",
    { p_project_id: id, p_is_featured: isFeatured },
  );
  if (error) return report("setWipProjectFeaturedInCurrents", error);
  if (typeof resultId !== "string") {
    return {
      data: null,
      error: {
        message: "The Currents project was not returned after updating.",
        code: "not_found",
      } as PostgrestError,
    };
  }
  return getWipProjectById(supabase, user.id, resultId);
}

export async function saveCurrentsFeaturedWip(
  supabase: SupabaseClient,
  input: {
    id?: string;
    title: string;
    category: string;
    image_url: string | null;
    notes: string | null;
    next_step: string | null;
  },
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { data: null, error: authError(userError) };
  if (!input.title.trim() || !input.category.trim()) {
    return {
      data: null,
      error: {
        message: "Project title and category are required.",
        code: "validation_error",
      } as PostgrestError,
    };
  }
  const { data: resultId, error } = await supabase.rpc(
    "save_currents_featured_wip",
    {
      p_project_id: input.id ?? null,
      p_title: input.title.trim(),
      p_category: input.category.trim(),
      p_image_url: input.image_url?.trim() || null,
      p_notes: input.notes?.trim() || null,
      p_next_step: input.next_step?.trim() || null,
    },
  );
  if (error) return report("saveCurrentsFeaturedWip", error);
  if (typeof resultId !== "string") {
    return {
      data: null,
      error: {
        message: "The Currents project was not returned after saving.",
        code: "not_found",
      } as PostgrestError,
    };
  }
  return getWipProjectById(supabase, user.id, resultId);
}

export async function updateWipProjectSteps(
  supabase: SupabaseClient,
  id: string,
  steps: WipProject["steps"],
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) {
    return { data: null, error: authError(userError) };
  }
  const { data, error } = await supabase
    .from("wip_projects")
    .update({ steps, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(SELECT)
    .single();
  if (error) return report("updateWipProjectSteps", error);
  return {
    data: normalizeProject(data as Record<string, unknown>),
    error: null,
  };
}

export async function deleteWipProject(
  supabase: SupabaseClient,
  id: string,
) {
  const { user, error: userError } = await requireAuthUser(supabase);
  if (userError || !user) return { error: authError(userError) };
  const { error } = await supabase
    .from("wip_projects")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return report("deleteWipProject", error);
  return { error: null };
}
