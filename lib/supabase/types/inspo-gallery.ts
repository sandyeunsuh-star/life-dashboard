export type InspoItem = {
  id: string;
  user_id: string;
  title: string;
  image_url: string;
  image_path: string;
  content_hash: string | null;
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
  "title" | "image_url" | "image_path" | "content_hash" | "tags" | "notes" | "source_url"
>;
