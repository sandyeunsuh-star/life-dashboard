export type LittleArtifactRow = {
  id: string;
  user_id: string;
  entry_date: string;
  year: number;
  title: string;
  note: string;
  image_url: string | null;
  created_at: string;
  updated_at: string;
};

export type LittleArtifactInput = {
  entry_date: string;
  title: string;
  note: string;
  image_url: string | null;
};
