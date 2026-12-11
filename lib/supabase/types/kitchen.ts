export type KitchenPantryLocation =
  | "Pantry"
  | "Fridge"
  | "Freezer"
  | "Spice Rack";

export type KitchenPantryItem = {
  id: string;
  user_id: string;
  name: string;
  note: string | null;
  location: KitchenPantryLocation;
  reward_points: number;
  is_used_up: boolean;
  used_up_at: string | null;
  created_at: string;
  updated_at: string;
};

export type KitchenRecipe = {
  id: string;
  user_id: string;
  paprika_uid: string | null;
  paprika_hash: string | null;
  title: string;
  categories: string[];
  ingredients_text: string | null;
  directions_text: string | null;
  prep_time: string | null;
  cook_time: string | null;
  source_url: string | null;
  photo_url: string | null;
  is_spotlight: boolean;
  is_cooked: boolean;
  cooked_at: string | null;
  reward_points: number;
  synced_at: string | null;
  created_at: string;
  updated_at: string;
};

export type KitchenSnapshot = {
  pantryItems: KitchenPantryItem[];
  recipes: KitchenRecipe[];
  lastSyncedAt: string | null;
};

export type AddKitchenPantryItemInput = {
  name: string;
  note?: string | null;
  location?: KitchenPantryLocation;
  reward_points?: number;
};

export type UpsertKitchenRecipeInput = {
  id?: string;
  paprika_uid?: string | null;
  paprika_hash?: string | null;
  title: string;
  categories?: string[];
  ingredients_text?: string | null;
  directions_text?: string | null;
  prep_time?: string | null;
  cook_time?: string | null;
  source_url?: string | null;
  photo_url?: string | null;
  is_spotlight?: boolean;
  reward_points?: number;
  synced_at?: string | null;
};