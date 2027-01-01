export type WorldTourSeason = "Winter" | "Spring" | "Summer" | "Autumn";

export type WorldTourChecklistItem = {
  id: string;
  label: string;
  done: boolean;
};

export type WorldTourMonthRow = {
  id: string;
  user_id: string;
  year: number;
  month: number;
  city: string;
  country: string;
  season: WorldTourSeason;
  climate_note: string;
  why_it_fits: string;
  at_home_ritual: string;
  outside_outing: string;
  beauty_hair: string;
  wardrobe_bag: string;
  cultural_habit: string;
  signature_dish: string;
  dish_notes: string;
  checklist: WorldTourChecklistItem[];
  is_completed: boolean;
  reflection_note: string;
  dish_verdict: string;
  outing_location: string;
  created_at: string;
  updated_at: string;
};

export type WorldTourMemoryRow = {
  id: string;
  user_id: string;
  month_id: string;
  title: string;
  entry_date: string;
  story: string;
  photo_url: string | null;
  tag: string;
  created_at: string;
  updated_at: string;
};

export type WorldTourMonthUpdate = Partial<
  Pick<
    WorldTourMonthRow,
    | "city"
    | "country"
    | "season"
    | "climate_note"
    | "why_it_fits"
    | "at_home_ritual"
    | "outside_outing"
    | "beauty_hair"
    | "wardrobe_bag"
    | "cultural_habit"
    | "signature_dish"
    | "dish_notes"
    | "checklist"
    | "is_completed"
    | "reflection_note"
    | "dish_verdict"
    | "outing_location"
  >
>;

export type WorldTourMemoryInput = {
  id?: string;
  month_id: string;
  title: string;
  entry_date: string;
  story: string;
  photo_url: string | null;
  tag: string;
};
