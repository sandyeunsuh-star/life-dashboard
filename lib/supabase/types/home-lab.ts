export type HomeLabCategory =
  | "Home & Maintenance"
  | "Organization"
  | "Tech / Gear"
  | "Pet Care"
  | "Routines";

export type HomeLabFriction = "Low" | "Medium" | "High";
export type HomeLabStatus = "open" | "testing" | "solved";

export type HomeLabItem = {
  id: string;
  user_id: string;
  title: string;
  category: HomeLabCategory;
  tidy_category_id: string | null;
  friction_level: HomeLabFriction;
  status: HomeLabStatus;
  reward_points: number;
  pain_points: string | null;
  hypothesis: string | null;
  supplies: string | null;
  solution_notes: string | null;
  image_url: string | null;
  after_image_url: string | null;
  points_awarded: boolean;
  solved_at: string | null;
  created_at: string;
  updated_at: string;
};

export type UpsertHomeLabItemInput = {
  id?: string;
  title: string;
  category: HomeLabCategory;
  tidy_category_id?: string | null;
  friction_level: HomeLabFriction;
  status: HomeLabStatus;
  reward_points: number;
  pain_points?: string | null;
  hypothesis?: string | null;
  supplies?: string | null;
  solution_notes?: string | null;
  image_url?: string | null;
  after_image_url?: string | null;
};
