export type LifeMicroPostRow = {
  id: string;
  user_id: string;
  parent_id: string | null;
  body: string;
  photo_url: string | null;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
};

export type LifeMicroPostThread = {
  root: LifeMicroPostRow;
  replies: LifeMicroPostRow[];
};

export type LifeFeedSnapshot = {
  threads: LifeMicroPostThread[];
};