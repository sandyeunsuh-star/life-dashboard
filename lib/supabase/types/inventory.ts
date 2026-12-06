export type InventoryStatus = "owned" | "wishlist";

export type InventoryCustomFieldDef = {
  id: string;
  label: string;
};

export type InventoryCollection = {
  id: string;
  user_id: string;
  title: string;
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
  image_url: string | null;
  tags: string[];
  notes: string | null;
  custom_fields: Record<string, string>;
  created_at: string;
  updated_at: string;
};

export type InventoryCollectionInput = Pick<
  InventoryCollection,
  "title" | "description" | "icon" | "cover_image_url" | "custom_field_defs"
>;

export type InventoryItemInput = Pick<
  InventoryItem,
  | "collection_id"
  | "name"
  | "status"
  | "image_url"
  | "tags"
  | "notes"
  | "custom_fields"
>;
