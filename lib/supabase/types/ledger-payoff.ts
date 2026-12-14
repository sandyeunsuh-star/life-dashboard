export type LedgerPayoffAmortizationType =
  | "equal_monthly_payment"
  | "equal_principal"
  | "custom";

export type LedgerPayoffInterestBasis = "actual_365" | "monthly_12";

export type LedgerPayoffPaymentKind =
  | "scheduled"
  | "manual_override"
  | "extra_principal";

export type LedgerPayoffInterestDividend =
  | "reapply"
  | "joy_vault";

export type LedgerPayoffCalmPrefs = {
  showRemainingBalance: boolean;
  showRemainingLifetimeInterest: boolean;
  showOriginalPayoffDate: boolean;
  showFullAmortizationSchedule: boolean;
  maskKrwAmounts: boolean;
};

export const DEFAULT_LEDGER_PAYOFF_CALM_PREFS: LedgerPayoffCalmPrefs = {
  showRemainingBalance: true,
  showRemainingLifetimeInterest: true,
  showOriginalPayoffDate: true,
  showFullAmortizationSchedule: false,
  maskKrwAmounts: false,
};

export type LedgerPayoffLoan = {
  id: string;
  user_id: string;
  name: string;
  linked_ledger_item_id: string | null;
  amortization_type: LedgerPayoffAmortizationType;
  original_principal: number;
  current_principal: number;
  annual_interest_rate: number;
  term_months: number;
  start_date: string;
  payment_day_of_month: number | null;
  interest_basis: LedgerPayoffInterestBasis;
  custom_monthly_payment: number | null;
  prepayment_fee_rate: number;
  fee_free_after_date: string;
  calm_prefs: LedgerPayoffCalmPrefs;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type LedgerPayoffMilestone = {
  id: string;
  user_id: string;
  loan_id: string;
  title: string;
  target_remaining_balance: number | null;
  target_percent_paid: number | null;
  bonus_points: number;
  achieved_at: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type LedgerPayoffPayment = {
  id: string;
  user_id: string;
  loan_id: string;
  payment_date: string;
  payment_kind: LedgerPayoffPaymentKind;
  schedule_period: string | null;
  principal_amount: number;
  interest_amount: number;
  extra_principal: number;
  prepayment_fee: number;
  interest_dividend_choice: LedgerPayoffInterestDividend | null;
  note: string | null;
  created_at: string;
};

export type LedgerPayoffSnapshot = {
  loans: LedgerPayoffLoan[];
  milestones: LedgerPayoffMilestone[];
  payments: LedgerPayoffPayment[];
};

export type UpsertLedgerPayoffLoanInput = {
  id?: string;
  name: string;
  linked_ledger_item_id?: string | null;
  amortization_type: LedgerPayoffAmortizationType;
  original_principal: number;
  current_principal: number;
  annual_interest_rate: number;
  term_months: number;
  start_date: string;
  payment_day_of_month?: number | null;
  interest_basis?: LedgerPayoffInterestBasis;
  custom_monthly_payment?: number | null;
  prepayment_fee_rate?: number;
  fee_free_after_date?: string;
  calm_prefs?: Partial<LedgerPayoffCalmPrefs>;
};

export type LogLedgerPayoffPaymentInput = {
  loan_id: string;
  payment_date: string;
  payment_kind?: LedgerPayoffPaymentKind;
  schedule_period?: string | null;
  principal_amount?: number;
  interest_amount?: number;
  extra_principal: number;
  interest_dividend_choice?: LedgerPayoffInterestDividend | null;
  note?: string | null;
  sync_linked_ledger?: boolean;
};