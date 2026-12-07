export type InspoItem = {
  id: string;
  user_id: string;
  title: string;
  image_url: string;
  image_path: string;
  tags: string[];
  notes: string | null;
  source_url: string | null;
  is_archived: boolean;
  promoted_wip_id: string | null;
  created_at: string;
  updated_at: string;
};

export type InspoItemInput = Pick<
  InspoItem,
  "title" | "image_url" | "image_path" | "tags" | "notes" | "source_url"
>;
