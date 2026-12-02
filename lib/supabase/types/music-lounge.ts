export type MusicVinylStatus = "owned" | "wishlist";

export type MusicVinyl = {
  id: string;
  user_id: string;
  title: string;
  artist: string;
  status: MusicVinylStatus;
  cover_url: string | null;
  release_year: number | null;
  genre: string | null;
  styles: string[];
  master_release_code: string | null;
  barcode: string | null;
  purchase_date: string | null;
  pressing_color: string | null;
  rpm: number | null;
  condition: string | null;
  tracks: string[];
  favorite_tracks: string[];
  listening_notes: string | null;
  moods: string[];
  is_spinning: boolean;
  spin_count: number;
  created_at: string;
  updated_at: string;
};

export type MusicVinylInput = Omit<
  MusicVinyl,
  | "id"
  | "user_id"
  | "is_spinning"
  | "spin_count"
  | "created_at"
  | "updated_at"
>;

export type MusicVinylCsvRow = MusicVinylInput;

export type MusicLoungeSnapshot = {
  records: MusicVinyl[];
};
