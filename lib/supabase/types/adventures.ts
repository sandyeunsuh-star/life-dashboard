export type AdventureLine = {
  name: string;
  color: string;
  short: string;
};

export type AdventureStatus = "visited" | "upcoming";

export type AdventureRow = {
  id: string;
  user_id: string;
  status: AdventureStatus;
  station_name: string;
  hangul: string | null;
  subway_line: string;
  subway_lines: string[];
  line_color: string;
  visit_date: string | null;
  favorite_find: string | null;
  field_notes: string | null;
  drive_url: string | null;
  photo_urls: string[];
  photo_captions: string[];
  created_at: string;
  updated_at: string;
};

export type UpsertAdventureInput = {
  id?: string;
  status: AdventureStatus;
  station_name: string;
  hangul?: string | null;
  subway_line: string;
  subway_lines: string[];
  line_color: string;
  visit_date: string | null;
  favorite_find?: string | null;
  field_notes?: string | null;
  drive_url?: string | null;
  photo_urls: string[];
  photo_captions: string[];
};
