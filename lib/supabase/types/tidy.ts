import type { TidyRecurrence, TidyRewardTier } from "@/lib/tidy/constants";
import type { DayKey } from "@/lib/weekly/constants";
import type { TidyHabitRow } from "@/lib/supabase/types/tidy-habit";
import type { TidyCategory } from "@/lib/supabase/types/tidy-category";

export type TidyMicroStep = {
  id: string;
  title: string;
  points: number;
  is_completed: boolean;
};

export type TidyPointLogKind =
  | "task_complete"
  | "task_undo"
  | "redeem"
  | "micro_step"
  | "micro_step_undo"
  | "mystery_spin"
  | "anytime_claim"
  | "ad_hoc_win"
  | "vault_skip"
  | "weekly_task"
  | "weekly_task_undo"
  | "habit_checkin"
  | "habit_checkin_undo"
  | "habit_graduation"
  | "gratitude"
  | "home_lab"
  | "ledger_win"
  | "annual_goal"
  | "library_book"
  | "apothecary"
  | "kitchen_pantry"
  | "kitchen_recipe"
  | "ledger_payoff";

export type TidyTask = {
  id: string;
  user_id: string;
  title: string;
  icon_key: string;
  category_id: string | null;
  points: number;
  recurrence: TidyRecurrence;
  completed_at: string | null;
  micro_steps: TidyMicroStep[];
  bundle_tag: string | null;
  created_at: string;
  updated_at: string;
};

export type TidyReward = {
  id: string;
  user_id: string;
  title: string;
  points_cost: number;
  image_path: string | null;
  image_url: string | null;
  link_url: string | null;
  source_url: string | null;
  vault_item_id: string | null;
  knitting_pattern_id: string | null;
  sewing_pattern_id: string | null;
  is_goal: boolean;
  is_repeatable: boolean;
  redeemed_count: number;
  tier: TidyRewardTier;
  is_mystery: boolean;
  created_at: string;
  updated_at: string;
};

export type TidyPointLog = {
  id: string;
  user_id: string;
  points: number;
  delta: number | null;
  kind: TidyPointLogKind;
  task_id: string | null;
  quick_task_id: string | null;
  reward_id: string | null;
  step_id: string | null;
  vault_item_id: string | null;
  weekly_task_id: string | null;
  tidy_task_id: string | null;
  home_lab_item_id: string | null;
  ledger_win_id: string | null;
  annual_goal_id: string | null;
  category_id: string | null;
  category_label: string | null;
  icon_key: string | null;
  color_token: string | null;
  task_title: string | null;
  library_book_id: string | null;
  reason: string | null;
  note: string | null;
  created_at: string;
};

export type TidyPointWin = Pick<
  TidyPointLog,
  | "id"
  | "points"
  | "kind"
  | "reason"
  | "task_id"
  | "vault_item_id"
  | "weekly_task_id"
  | "created_at"
  | "tidy_task_id"
  | "note"
  | "category_id"
  | "category_label"
  | "icon_key"
  | "color_token"
  | "task_title"
>;

export type TidyWeeklyRecapLog = Pick<
  TidyPointLog,
  | "id"
  | "points"
  | "delta"
  | "kind"
  | "created_at"
  | "task_title"
  | "note"
  | "reason"
  | "category_id"
  | "category_label"
  | "icon_key"
  | "color_token"
> & {
  category: {
    category_label: string;
    icon_key: string;
    color_token: string;
  } | null;
};

export type TidyGuildSnapshot = {
  tasks: TidyTask[];
  categories: TidyCategory[];
  rewards: TidyReward[];
  pointBalance: number;
  /** Count of `anytime_claim` logs per task id. */
  anytimeClaimCounts: Record<string, number>;
  recentPointWins: TidyPointWin[];
  habits: TidyHabitRow[];
  /** Fixed clock for SSR + hydration (ISO). */
  referenceNowIso: string;
  /** Local calendar date (YYYY-MM-DD) paired with `referenceNowIso`. */
  todayDateIso: string;
  weekStart: string;
  weeklySchedule: Record<string, DayKey>;
};