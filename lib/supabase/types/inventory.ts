export type InventoryStatus = "owned" | "wishlist";

export type InventoryCustomFieldType = "text" | "dropdown" | "date";

export type InventoryCustomFieldDef = {
  id: string;
  label: string;
  type: InventoryCustomFieldType;
  options?: string[];
};

export type InventoryCollection = {
  id: string;
  user_id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  icon: string | null;
  cover_image_url: string | null;
  custom_field_defs: InventoryCustomFieldDef[];
  created_at: string;
  updated_at: string;
};

export type InventoryItem = {
  id: string;
  user_id: string;
  collection_id: string;
  name: string;
  status: InventoryStatus;
  quantity: number;
  has_scraps: boolean;
  scrap_note: string | null;
  image_url: string | null;
  color_hex: string | null;
  tags: string[];
  notes: string | null;
  /** Local calendar date (YYYY-MM-DD). */
  purchase_date?: string | null;
  custom_fields: Record<string, string>;
  created_at: string;
  updated_at: string;
};

export type InventoryCollectionInput = Pick<
  InventoryCollection,
  "title" | "subtitle" | "description" | "icon" | "cover_image_url" | "custom_field_defs"
>;

export type InventoryItemInput = Pick<
  InventoryItem,
  | "collection_id"
  | "name"
  | "status"
  | "quantity"
  | "has_scraps"
  | "scrap_note"
  | "image_url"
  | "color_hex"
  | "tags"
  | "notes"
  | "purchase_date"
  | "custom_fields"
>;
