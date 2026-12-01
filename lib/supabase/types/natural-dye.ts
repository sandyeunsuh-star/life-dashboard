export type NaturalDyeFiberType =
  | "Wool"
  | "Silk"
  | "Cotton"
  | "Linen"
  | "Alpaca"
  | "Blend";

export type NaturalDyeMordantType =
  | "Alum"
  | "Alum + Cream of Tartar"
  | "Soy Milk"
  | "Tannin + Alum"
  | "None";

export type NaturalDyeModifierType =
  | "None"
  | "Iron (Afterbath)"
  | "Citric Acid"
  | "Soda Ash";

export type NaturalDyeBatchRow = {
  id: string;
  user_id: string;
  title: string;
  dye_source: string;
  dye_form: string;
  fiber_type: NaturalDyeFiberType;
  wof_grams: number;
  mordant_pct: number;
  mordant_type: NaturalDyeMordantType;
  cream_of_tartar_pct: number;
  dye_pct: number;
  modifier_pct: number;
  modifier_type: NaturalDyeModifierType;
  swatch_hex: string;
  batch_date: string;
  vat_notes: string | null;
  photo_url: string | null;
  created_at: string;
  updated_at: string;
};

export type NaturalDyeBatchInput = Omit<
  NaturalDyeBatchRow,
  "id" | "user_id" | "created_at" | "updated_at"
>;
