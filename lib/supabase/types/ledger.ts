export type LedgerAnchor = {
  user_id: string;
  reminder: string;
  status_label: string;
  soft_numbers_mode: boolean;
  updated_at: string;
};

export type LedgerGroup = {
  id: string;
  user_id: string;
  name: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type LedgerItem = {
  id: string;
  user_id: string;
  group_id: string;
  name: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type LedgerEntry = {
  id: string;
  user_id: string;
  item_id: string;
  month_date: string;
  amount: number;
  context_note: string | null;
  created_at: string;
  updated_at: string;
};

export type LedgerWin = {
  id: string;
  user_id: string;
  win_text: string;
  created_at: string;
};

export type LedgerSnapshot = {
  anchor: LedgerAnchor | null;
  groups: LedgerGroup[];
  items: LedgerItem[];
  entries: LedgerEntry[];
  wins: LedgerWin[];
};
