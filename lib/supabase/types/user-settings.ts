import type { QuickCopySettings, RecurringTemplate } from "@/lib/weekly/constants";

export type UserSettingsRow = {
  user_id: string;
  quick_copy: QuickCopySettings;
  recurring_template: RecurringTemplate;
  home_banner_url: string | null;
  home_banner_color: string;
  pinned_nav_hrefs: string[];
  updated_at: string;
};