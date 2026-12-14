import type {
  LedgerPayoffAmortizationType,
  LedgerPayoffLoan,
  LedgerPayoffPayment,
} from "@/lib/supabase/types/ledger-payoff";

export type AmortizationScheduleRow = {
  periodIndex: number;
  periodMonth: string;
  payment: number;
  principal: number;
  interest: number;
  extraPrincipal: number;
  prepaymentFee: number;
  endingBalance: number;
  isActual: boolean;
  isPast: boolean;
  overrideNote: string | null;
};

export type LoanPayoffInsights = {
  percentPaid: number;
  baselinePercentPaid: number;
  monthsAhead: number;
  acceleratedDebtFreeMonth: string | null;
  baselineDebtFreeMonth: string | null;
  remainingLifetimeInterest: number;
  baselineRemainingLifetimeInterest: number;
  interestSavedToDate: number;
  principalPaidOff: number;
};

export type ExtraPrincipalSimulation = {
  monthsShavedOff: number;
  grossInterestSaved: number;
  estimatedPrepaymentFee: number;
  netInterestSaved: number;
  reapplyEndingBalance: number;
  keepDividendInterest: number;
  newDebtFreeMonth: string | null;
};

const MAX_MONTHS = 600;

function monthlyRate(annualPercent: number) {
  return annualPercent / 100 / 12;
}

function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + months, d));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function periodMonthFromStart(startDate: string, periodIndex: number): string {
  const [y, m] = startDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + periodIndex, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function todayIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function monthsBetween(startIso: string, endIso: string): number {
  const [sy, sm] = startIso.split("-").map(Number);
  const [ey, em] = endIso.split("-").map(Number);
  return (ey - sy) * 12 + (em - sm);
}

export function calculateEqualMonthlyPayment(
  principal: number,
  annualRatePercent: number,
  termMonths: number,
): number {
  if (principal <= 0 || termMonths <= 0) return 0;
  const r = monthlyRate(annualRatePercent);
  if (r === 0) return Math.round(principal / termMonths);
  const factor = Math.pow(1 + r, termMonths);
  return Math.round((principal * r * factor) / (factor - 1));
}

export function calculatePrepaymentFee(
  extraPrincipal: number,
  feeRatePercent: number,
  paymentDate: string,
  startDate: string,
  feeFreeAfterDate: string,
): number {
  if (extraPrincipal <= 0 || feeRatePercent <= 0) return 0;
  if (paymentDate >= feeFreeAfterDate) return 0;
  const totalMs =
    new Date(feeFreeAfterDate).getTime() - new Date(startDate).getTime();
  const remainingMs =
    new Date(feeFreeAfterDate).getTime() - new Date(paymentDate).getTime();
  if (totalMs <= 0 || remainingMs <= 0) return 0;
  const prorated = extraPrincipal * (feeRatePercent / 100) * (remainingMs / totalMs);
  return Math.round(prorated);
}

function scheduledPaymentAmount(
  amortizationType: LedgerPayoffAmortizationType,
  balance: number,
  originalPrincipal: number,
  annualRatePercent: number,
  termMonths: number,
  periodIndex: number,
  customMonthlyPayment: number | null,
): number {
  const r = monthlyRate(annualRatePercent);
  if (amortizationType === "equal_principal") {
    const principalSlice = originalPrincipal / termMonths;
    const interest = balance * r;
    return Math.round(principalSlice + interest);
  }
  if (amortizationType === "custom" && customMonthlyPayment != null) {
    return Math.round(customMonthlyPayment);
  }
  return calculateEqualMonthlyPayment(originalPrincipal, annualRatePercent, termMonths);
}

export type BuildScheduleOptions = {
  originalPrincipal: number;
  currentPrincipal: number;
  annualInterestRate: number;
  termMonths: number;
  startDate: string;
  amortizationType: LedgerPayoffAmortizationType;
  customMonthlyPayment: number | null;
  prepaymentFeeRate: number;
  feeFreeAfterDate: string;
  payments?: LedgerPayoffPayment[];
  extraPrincipalByMonth?: Map<string, number>;
  asOfDate?: string;
};

function paymentMapByPeriod(payments: LedgerPayoffPayment[] = []) {
  const overrides = new Map<string, LedgerPayoffPayment>();
  const extras = new Map<string, number>();
  for (const payment of payments) {
    if (payment.schedule_period && payment.payment_kind === "manual_override") {
      overrides.set(payment.schedule_period.slice(0, 7), payment);
    }
    const key = payment.schedule_period?.slice(0, 7) ?? payment.payment_date.slice(0, 7);
    if (payment.extra_principal > 0) {
      extras.set(key, (extras.get(key) ?? 0) + payment.extra_principal);
    }
  }
  return { overrides, extras };
}

export function buildAmortizationSchedule(
  options: BuildScheduleOptions,
): AmortizationScheduleRow[] {
  const {
    originalPrincipal,
    annualInterestRate,
    termMonths,
    startDate,
    amortizationType,
    customMonthlyPayment,
    prepaymentFeeRate,
    feeFreeAfterDate,
    payments = [],
    asOfDate = todayIsoDate(),
  } = options;

  const { overrides, extras } = paymentMapByPeriod(payments);
  const rows: AmortizationScheduleRow[] = [];
  let balance = originalPrincipal;
  const r = monthlyRate(annualInterestRate);
  const todayYm = asOfDate.slice(0, 7);

  for (let i = 0; i < termMonths && balance > 0 && i < MAX_MONTHS; i++) {
    const periodMonth = periodMonthFromStart(startDate, i);
    const override = overrides.get(periodMonth);
    const extra =
      extras.get(periodMonth) ??
      (options.extraPrincipalByMonth?.get(periodMonth) ?? 0);

    let interest: number;
    let principal: number;
    let payment: number;
    let prepaymentFee = 0;
    let note: string | null = null;

    if (override) {
      interest = Math.round(override.interest_amount);
      principal = Math.round(override.principal_amount);
      payment = principal + interest;
      note = override.note;
    } else {
      payment = scheduledPaymentAmount(
        amortizationType,
        balance,
        originalPrincipal,
        annualInterestRate,
        termMonths,
        i,
        customMonthlyPayment,
      );
      interest = Math.round(balance * r);
      if (amortizationType === "equal_principal") {
        principal = Math.min(
          Math.round(originalPrincipal / termMonths),
          balance,
        );
      } else {
        principal = Math.min(Math.max(payment - interest, 0), balance);
      }
      payment = principal + interest;
    }

    if (extra > 0) {
      const payDate = `${periodMonth}-15`;
      prepaymentFee = calculatePrepaymentFee(
        extra,
        prepaymentFeeRate,
        payDate,
        startDate,
        feeFreeAfterDate,
      );
    }

    const totalPrincipal = Math.min(principal + extra, balance);
    balance = Math.max(balance - totalPrincipal, 0);

    rows.push({
      periodIndex: i,
      periodMonth,
      payment: payment + extra,
      principal: totalPrincipal,
      interest,
      extraPrincipal: extra,
      prepaymentFee,
      endingBalance: Math.round(balance),
      isActual: periodMonth <= todayYm,
      isPast: periodMonth < todayYm,
      overrideNote: note,
    });

    if (balance <= 0) break;
  }

  return rows;
}

export function sumRemainingInterest(
  schedule: AmortizationScheduleRow[],
  fromPeriodMonth: string,
): number {
  return schedule
    .filter((row) => row.periodMonth >= fromPeriodMonth)
    .reduce((sum, row) => sum + row.interest, 0);
}

export function debtFreeMonth(schedule: AmortizationScheduleRow[]): string | null {
  const last = schedule[schedule.length - 1];
  return last?.endingBalance === 0 ? last.periodMonth : null;
}

export function balanceOnOriginalScheduleAt(
  loan: Pick<
    LedgerPayoffLoan,
    | "original_principal"
    | "annual_interest_rate"
    | "term_months"
    | "start_date"
    | "amortization_type"
    | "custom_monthly_payment"
    | "prepayment_fee_rate"
    | "fee_free_after_date"
    | "current_principal"
  >,
  asOfDate: string = todayIsoDate(),
): number {
  const schedule = buildAmortizationSchedule({
    originalPrincipal: loan.original_principal,
    currentPrincipal: loan.current_principal,
    annualInterestRate: loan.annual_interest_rate,
    termMonths: loan.term_months,
    startDate: loan.start_date,
    amortizationType: loan.amortization_type,
    customMonthlyPayment: loan.custom_monthly_payment,
    prepaymentFeeRate: loan.prepayment_fee_rate,
    feeFreeAfterDate: loan.fee_free_after_date,
    payments: [],
    asOfDate,
  });
  const ym = asOfDate.slice(0, 7);
  const row =
    [...schedule].reverse().find((r) => r.periodMonth <= ym) ?? schedule[0];
  return row?.endingBalance ?? loan.original_principal;
}

export function buildScheduleWithActualPayments(
  loan: LedgerPayoffLoan,
  payments: LedgerPayoffPayment[],
  asOfDate: string = todayIsoDate(),
): AmortizationScheduleRow[] {
  return buildAmortizationSchedule({
    originalPrincipal: loan.original_principal,
    currentPrincipal: loan.current_principal,
    annualInterestRate: loan.annual_interest_rate,
    termMonths: loan.term_months,
    startDate: loan.start_date,
    amortizationType: loan.amortization_type,
    customMonthlyPayment: loan.custom_monthly_payment,
    prepaymentFeeRate: loan.prepayment_fee_rate,
    feeFreeAfterDate: loan.fee_free_after_date,
    payments,
    asOfDate,
  });
}

export function computePayoffInsights(
  loan: LedgerPayoffLoan,
  payments: LedgerPayoffPayment[],
  asOfDate: string = todayIsoDate(),
): LoanPayoffInsights {
  const baselineBalance = balanceOnOriginalScheduleAt(loan, asOfDate);
  const percentPaid =
    loan.original_principal > 0
      ? (loan.original_principal - loan.current_principal) / loan.original_principal
      : 0;
  const baselinePercentPaid =
    loan.original_principal > 0
      ? (loan.original_principal - baselineBalance) / loan.original_principal
      : 0;

  const baselineSchedule = buildAmortizationSchedule({
    originalPrincipal: loan.original_principal,
    currentPrincipal: loan.current_principal,
    annualInterestRate: loan.annual_interest_rate,
    termMonths: loan.term_months,
    startDate: loan.start_date,
    amortizationType: loan.amortization_type,
    customMonthlyPayment: loan.custom_monthly_payment,
    prepaymentFeeRate: loan.prepayment_fee_rate,
    feeFreeAfterDate: loan.fee_free_after_date,
    payments: [],
    asOfDate,
  });

  const actualSchedule = buildScheduleWithActualPayments(loan, payments, asOfDate);
  const baselineDebtFreeMonth = debtFreeMonth(baselineSchedule);
  const acceleratedDebtFreeMonth = debtFreeMonth(actualSchedule);

  const todayYm = asOfDate.slice(0, 7);
  const monthsFromStart = Math.max(
    0,
    monthsBetween(loan.start_date.slice(0, 7) + "-01", asOfDate),
  );

  let monthsAhead = 0;
  if (baselineDebtFreeMonth && acceleratedDebtFreeMonth) {
    monthsAhead =
      monthsBetween(acceleratedDebtFreeMonth + "-01", baselineDebtFreeMonth + "-01");
  } else if (baselineBalance > loan.current_principal) {
    const progressGap = baselineBalance - loan.current_principal;
    const avgPrincipalPerMonth =
      loan.original_principal / Math.max(loan.term_months, 1);
    monthsAhead = avgPrincipalPerMonth > 0 ? progressGap / avgPrincipalPerMonth : 0;
  }

  const baselineRemaining = sumRemainingInterest(baselineSchedule, todayYm);
  const actualRemaining = sumRemainingInterest(actualSchedule, todayYm);

  return {
    percentPaid,
    baselinePercentPaid,
    monthsAhead: Math.round(monthsAhead * 10) / 10,
    acceleratedDebtFreeMonth,
    baselineDebtFreeMonth,
    remainingLifetimeInterest: actualRemaining,
    baselineRemainingLifetimeInterest: baselineRemaining,
    interestSavedToDate: Math.max(0, baselineRemaining - actualRemaining),
    principalPaidOff: loan.original_principal - loan.current_principal,
  };
}

export function simulateExtraPrincipal(
  loan: LedgerPayoffLoan,
  payments: LedgerPayoffPayment[],
  extraPrincipal: number,
  paymentDate: string = todayIsoDate(),
  interestDividendReapply: boolean,
): ExtraPrincipalSimulation {
  const payYm = paymentDate.slice(0, 7);
  const extraMap = new Map<string, number>();
  extraMap.set(payYm, extraPrincipal);

  const baselineSchedule = buildScheduleWithActualPayments(loan, payments);
  const baselineMonths =
    baselineSchedule.length > 0
      ? baselineSchedule.length
      : loan.term_months;
  const baselineInterest = baselineSchedule.reduce((s, r) => s + r.interest, 0);

  const boostedSchedule = buildAmortizationSchedule({
    originalPrincipal: loan.original_principal,
    currentPrincipal: Math.max(loan.current_principal - extraPrincipal, 0),
    annualInterestRate: loan.annual_interest_rate,
    termMonths: loan.term_months,
    startDate: loan.start_date,
    amortizationType: loan.amortization_type,
    customMonthlyPayment: loan.custom_monthly_payment,
    prepaymentFeeRate: loan.prepayment_fee_rate,
    feeFreeAfterDate: loan.fee_free_after_date,
    payments,
    extraPrincipalByMonth: extraMap,
    asOfDate: paymentDate,
  });

  const fee = calculatePrepaymentFee(
    extraPrincipal,
    loan.prepayment_fee_rate,
    paymentDate,
    loan.start_date,
    loan.fee_free_after_date,
  );

  const newMonths = boostedSchedule.length;
  const newInterest = boostedSchedule.reduce((s, r) => s + r.interest, 0);
  const grossSaved = Math.max(0, baselineInterest - newInterest);
  const netSaved = Math.max(0, grossSaved - fee);
  const monthsShaved = Math.max(0, baselineMonths - newMonths);

  const reapplyExtra = interestDividendReapply ? netSaved : 0;
  const reapplySchedule =
    reapplyExtra > 0
      ? buildAmortizationSchedule({
          originalPrincipal: loan.original_principal,
          currentPrincipal: Math.max(
            loan.current_principal - extraPrincipal - reapplyExtra,
            0,
          ),
          annualInterestRate: loan.annual_interest_rate,
          termMonths: loan.term_months,
          startDate: loan.start_date,
          amortizationType: loan.amortization_type,
          customMonthlyPayment: loan.custom_monthly_payment,
          prepaymentFeeRate: loan.prepayment_fee_rate,
          feeFreeAfterDate: loan.fee_free_after_date,
          payments,
          extraPrincipalByMonth: extraMap,
          asOfDate: paymentDate,
        })
      : boostedSchedule;

  const endingBalance =
    reapplySchedule[reapplySchedule.length - 1]?.endingBalance ?? 0;

  return {
    monthsShavedOff: monthsShaved,
    grossInterestSaved: grossSaved,
    estimatedPrepaymentFee: fee,
    netInterestSaved: netSaved,
    reapplyEndingBalance: endingBalance,
    keepDividendInterest: interestDividendReapply ? 0 : netSaved,
    newDebtFreeMonth: debtFreeMonth(reapplySchedule),
  };
}

export function milestoneTrackPercent(
  milestone: {
    target_remaining_balance: number | null;
    target_percent_paid: number | null;
  },
  originalPrincipal: number,
): number {
  if (milestone.target_percent_paid != null) {
    return Math.min(1, Math.max(0, milestone.target_percent_paid / 100));
  }
  if (
    milestone.target_remaining_balance != null &&
    originalPrincipal > 0
  ) {
    const paid =
      (originalPrincipal - milestone.target_remaining_balance) / originalPrincipal;
    return Math.min(1, Math.max(0, paid));
  }
  return 0;
}

export function defaultFeeFreeAfterDate(startDate: string): string {
  return addMonths(startDate, 36);
}