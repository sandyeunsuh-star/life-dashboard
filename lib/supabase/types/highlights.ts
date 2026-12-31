import type { HighlightReflectionPrompt } from "@/lib/highlights/constants";

export type LifeHighlightEditionKind = "year_in_review" | "month";

export type LifeHighlightEditionRow = {
  id: string;
  user_id: string;
  edition_kind: LifeHighlightEditionKind;
  edition_number: number;
  year: number;
  month: number | null;
  title: string;
  mood_headline: string | null;
  hero_photo_url: string | null;
  hero_note: string | null;
  reflection_prompts: HighlightReflectionPrompt[];
  is_sealed: boolean;
  created_at: string;
  updated_at: string;
};

export type LifeHighlightItemRow = {
  id: string;
  user_id: string;
  edition_id: string;
  title: string;
  moment_date: string | null;
  story: string;
  photo_url: string | null;
  tags: string[];
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type LifeReleaseKeepKind = "release" | "keep";

export type LifeReleaseKeepItemRow = {
  id: string;
  user_id: string;
  edition_id: string;
  kind: LifeReleaseKeepKind;
  body: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type HighlightsEditionSnapshot = {
  edition: LifeHighlightEditionRow;
  items: LifeHighlightItemRow[];
  releaseKeep: LifeReleaseKeepItemRow[];
};

export type HighlightsListSnapshot = {
  editions: LifeHighlightEditionRow[];
  activeEditionId: string | null;
};