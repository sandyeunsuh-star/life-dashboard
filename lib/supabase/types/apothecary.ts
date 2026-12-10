export type ApothecaryOilStatus = "owned" | "wishlist";
export type ApothecaryNoteTier = "Top" | "Middle" | "Base";

export type ApothecaryOilRow = {
  id: string;
  user_id: string;
  name: string;
  brand: string | null;
  status: ApothecaryOilStatus;
  ownership_status: ApothecaryOilStatus;
  note_tier: ApothecaryNoteTier | null;
  sets: string[];
  set_name: string | null;
  moods: string[];
  mood: string | null;
  scent_types: string[];
  scent_type: string | null;
  bottle_size: string | null;
  catalog_number: string | null;
  set_count: number | null;
  image_url: string | null;
  is_running_low: boolean;
  aroma_notes: string | null;
  created_at: string;
  updated_at: string;
};

export type ApothecaryOilInput = Omit<
  ApothecaryOilRow,
  "id" | "user_id" | "created_at" | "updated_at"
> &
  Partial<
    Pick<
      ApothecaryOilRow,
      | "ownership_status"
      | "set_name"
      | "mood"
      | "scent_type"
      | "bottle_size"
      | "catalog_number"
      | "set_count"
    >
  >;

export type ApothecaryCsvImportRow = ApothecaryOilInput & {
  ownershipSpecified: boolean;
};

export type ApothecaryBulkUpdatePatch = {
  status?: ApothecaryOilStatus;
  brand?: string | null;
  bottle_size?: string | null;
  tagMode?: "append" | "replace";
  sets?: string[];
  moods?: string[];
  scent_types?: string[];
};

export type ApothecaryBlendOil = {
  oil_id: string;
  oil_name: string;
  note_tier: "top" | "middle" | "base";
  drops: number;
};

export type ApothecaryBlendRow = {
  id: string;
  user_id: string;
  title: string;
  recipe: ApothecaryBlendOil[];
  is_active_diffuser: boolean;
  is_saved_formula: boolean;
  created_at: string;
  updated_at: string;
};

export type ApothecaryDiffuseLog = {
  id: string;
  user_id: string;
  blend_id: string | null;
  title: string;
  oil_ids: string[];
  recipe: ApothecaryBlendOil[];
  diffused_at: string;
};

export type ApothecaryOilDiffuseStats = {
  diffuseCount: number;
  lastDiffusedAt: string | null;
};

export type ApothecarySnapshot = {
  oils: ApothecaryOilRow[];
  blends: ApothecaryBlendRow[];
  oilDiffuseStats: Record<string, ApothecaryOilDiffuseStats>;
  blendDiffuseCounts: Record<string, number>;
  recentDiffuseLogs: ApothecaryDiffuseLog[];
  ritualLoggedToday: boolean;
  todayDate: string;
};
