import type { MemoryTagColor } from "@/lib/memories/tag-colors";

export type LifeMemoryTagRow = {
  id: string;
  user_id: string;
  name: string;
  color_token: MemoryTagColor;
  created_at: string;
  updated_at: string;
};

export type LifeMemoryRow = {
  id: string;
  user_id: string;
  title: string;
  era_label: string | null;
  memory_date: string | null;
  story: string | null;
  photo_url: string | null;
  is_favorite: boolean;
  tags: string[];
  created_at: string;
  updated_at: string;
};

export type MemoriesSnapshot = {
  memories: LifeMemoryRow[];
  tags: LifeMemoryTagRow[];
};

export type UpsertLifeMemoryInput = {
  id?: string;
  title: string;
  era_label?: string | null;
  memory_date?: string | null;
  story?: string | null;
  photo_url?: string | null;
  is_favorite?: boolean;
  tags?: string[];
};