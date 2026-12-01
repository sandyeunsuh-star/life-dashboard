export type TemperatureBlanketBandRow = {
  id: string;
  user_id: string;
  min_temp_f: number | null;
  max_temp_f: number | null;
  yarn_name: string;
  hex_color: string;
  brand: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type TemperatureBlanketBandInput = {
  min_temp_f: number | null;
  max_temp_f: number | null;
  yarn_name: string;
  hex_color: string;
  brand?: string | null;
};

export type TemperatureBlanketDayRow = {
  id: string;
  user_id: string;
  day_date: string;
  temp_f: number;
  temp_c: number;
  is_knitted: boolean;
  note: string | null;
  created_at: string;
  updated_at: string;
};

export type UpsertTemperatureBlanketDayInput = {
  day_date: string;
  temp_f: number;
  temp_c: number;
  is_knitted: boolean;
  note?: string | null;
};
