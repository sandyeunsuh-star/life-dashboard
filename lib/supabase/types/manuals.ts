export const MANUAL_CATEGORIES = [
  "Appliances",
  "Electronics & Tech",
  "Home & HVAC",
  "Craft & Sewing",
  "Furniture & Other",
] as const;

export type ManualCategory = (typeof MANUAL_CATEGORIES)[number];

export type ManualFile = {
  path: string;
  url: string;
  name: string;
  size: number;
};

export type Manual = {
  id: string;
  user_id: string;
  title: string;
  brand: string | null;
  model_number: string | null;
  category: ManualCategory;
  room: string | null;
  purchase_date: string | null;
  warranty_notes: string | null;
  notes: string | null;
  pdf_url: string;
  pdf_path: string;
  file_size_bytes: number;
  manual_files: ManualFile[];
  created_at: string;
  updated_at: string;
};

export type UpsertManualInput = {
  id?: string;
  title: string;
  brand: string;
  model_number: string;
  category: ManualCategory;
  room: string;
  purchase_date: string;
  warranty_notes: string;
  notes: string;
  pdf_url: string;
  pdf_path: string;
  file_size_bytes: number;
  manual_files: ManualFile[];
};
