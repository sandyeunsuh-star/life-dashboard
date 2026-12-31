export type LifeGoodThingRow = {
  id: string;
  user_id: string;
  title: string;
  story: string;
  category: string | null;
  happened_on: string;
  is_favorite: boolean;
  created_at: string;
  updated_at: string;
};