export type WipProjectStatus = "active" | "paused" | "idea" | "finished";

export const WIP_STARTER_CATEGORIES = [
  "Sewing",
  "Scrapbooking",
  "Knitting & Crochet",
  "Stained Glass",
  "Paper & Mixed Media",
];

export type WipProjectStep = {
  id: string;
  text: string;
  checked: boolean;
};

export type WipTutorialLink = {
  id: string;
  label: string;
  url: string;
};

export type WipCraftSource = "knitting_nook" | "sewing_corner";

export type WipProjectSupply = {
  id: string;
  inventory_item_id: string;
  quantity_used: number;
  deducted_from_inventory: boolean;
};

export type WipProjectSupplyInput = {
  inventory_item_id: string;
  quantity_used: number;
  deducted_from_inventory?: boolean;
};

export type WipProject = {
  id: string;
  user_id: string;
  title: string;
  category: string;
  status: WipProjectStatus;
  next_step: string | null;
  steps: WipProjectStep[];
  tutorial_links: WipTutorialLink[];
  supplies_needed: string | null;
  notes: string | null;
  reflection_notes: string | null;
  image_url: string | null;
  reference_images: string[];
  linked_inventory_ids: string[];
  linked_supplies: WipProjectSupply[];
  craft_source: WipCraftSource | null;
  craft_source_id: string | null;
  is_featured_in_currents: boolean;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
};

export type WipProjectInput = Omit<
  WipProject,
  "id" | "user_id" | "created_at" | "updated_at" | "linked_supplies"
> & {
  linked_supplies: WipProjectSupplyInput[];
};
