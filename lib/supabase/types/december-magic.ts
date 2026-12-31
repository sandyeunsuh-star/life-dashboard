export type DecemberMagicTraditionRow = {
  id: string;
  user_id: string;
  year: number;
  idea: string;
  details: string | null;
  is_done: boolean;
  created_at: string;
  updated_at: string;
};

export type DecemberMagicRepeatTraditionTag = "keep" | "new";

export type DecemberMagicRepeatTradition = {
  id: string;
  label: string;
  tag: DecemberMagicRepeatTraditionTag | null;
};

export type DecemberMagicReflectionRow = {
  id: string;
  user_id: string;
  year: number;
  repeat_traditions: DecemberMagicRepeatTradition[];
  favorite_bake_drink: string | null;
  favorite_scent: string | null;
  favorite_watch: string | null;
  coziest_moment: string | null;
  closing_note: string | null;
  created_at: string;
  updated_at: string;
};

export type UpsertDecemberMagicReflectionInput = {
  year: number;
  repeat_traditions: DecemberMagicRepeatTradition[];
  favorite_bake_drink: string | null;
  favorite_scent: string | null;
  favorite_watch: string | null;
  coziest_moment: string | null;
  closing_note: string | null;
};

export type DecemberMagicMovieRow = {
  id: string;
  user_id: string;
  year: number;
  title: string;
  note: string | null;
  poster_url: string | null;
  is_watched: boolean;
  created_at: string;
  updated_at: string;
};

export type CreateDecemberMagicMovieInput = {
  year: number;
  title: string;
  note?: string | null;
  poster_url?: string | null;
};

export type UpdateDecemberMagicMovieInput = {
  id: string;
  year: number;
  title: string;
  note: string | null;
  poster_url: string | null;
};

export type DecemberMagicPhoto = {
  url: string;
  caption: string;
};

export type DecemberMagicEntryRow = {
  id: string;
  user_id: string;
  year: number;
  day_number: number;
  entry_date: string;
  story_headline: string | null;
  story_text: string | null;
  photos: DecemberMagicPhoto[];
  created_at: string;
  updated_at: string;
};

export type UpsertDecemberMagicEntryInput = {
  year: number;
  day_number: number;
  story_headline: string;
  story_text: string;
  photos: DecemberMagicPhoto[];
};
