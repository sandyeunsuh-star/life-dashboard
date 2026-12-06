export type WipProjectStatus = "active" | "paused" | "idea" | "finished";

export type WipProjectStep = {
  id: string;
  text: string;
  checked: boolean;
};

export type WipTutorialLink = {
  id: string;
  label: string;
  url: string;
};

export type WipProject = {
  id: string;
  user_id: string;
  title: string;
  category: string;
  status: WipProjectStatus;
  next_step: string | null;
  steps: WipProjectStep[];
  tutorial_links: WipTutorialLink[];
  supplies_needed: string | null;
  notes: string | null;
  reflection_notes: string | null;
  image_url: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
};

export type WipProjectInput = Omit<
  WipProject,
  "id" | "user_id" | "created_at" | "updated_at"
>;
