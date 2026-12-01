export const GOAL_CATEGORIES = [
  "Personal",
  "Creative",
  "Home",
  "Health",
  "Adventure",
  "Money",
] as const;

export type GoalCategory = (typeof GOAL_CATEGORIES)[number];

export type GoalYear = {
  id: string;
  user_id: string;
  year: number;
  word_of_year: string | null;
  intention: string | null;
  created_at: string;
  updated_at: string;
};

export type AnnualGoal = {
  id: string;
  user_id: string;
  year: number;
  goal_number: number;
  title: string;
  category: GoalCategory;
  is_completed: boolean;
  completed_at: string | null;
  reward_points: number;
  points_awarded: boolean;
  memory_notes: string | null;
  photo_urls: string[];
  photo_captions: string[];
  created_at: string;
  updated_at: string;
};

export type GoalSnapshot = {
  year: number;
  yearPlaque: GoalYear | null;
  goals: AnnualGoal[];
};

export type SaveAnnualGoalInput = {
  id?: string;
  year: number;
  goal_number: number;
  title: string;
  category: GoalCategory;
  is_completed: boolean;
  completed_at: string | null;
  reward_points: number;
  memory_notes: string | null;
  photo_urls: string[];
  photo_captions: string[];
};
