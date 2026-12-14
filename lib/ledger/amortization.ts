import type {
  LedgerPayoffAmortizationType,
  LedgerPayoffInterestBasis,
  LedgerPayoffLoan,
  LedgerPayoffPayment,
} from "@/lib/supabase/types/ledger-payoff";

export type AmortizationScheduleRow = {
  periodIndex: number;
  periodMonth: string;
  paymentDueDate: string;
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

function isoUtc(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function daysInMonthUtc(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function clampPaymentDay(year: number, month: number, paymentDay: number): number {
  return Math.min(paymentDay, daysInMonthUtc(year, month));
}

function addMonthsPreserveDay(isoDate: string, months: number, paymentDay: number): string {
  const [y, m] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + months, 1));
  const ny = date.getUTCFullYear();
  const nm = date.getUTCMonth() + 1;
  const day = clampPaymentDay(ny, nm, paymentDay);
  return isoUtc(ny, nm, day);
}

function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + months, d));
  return isoUtc(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
  );
}

export function defaultPaymentDayOfMonth(startDate: string): number {
  return Number(startDate.split("-")[2]);
}

export function resolvePaymentDayOfMonth(
  startDate: string,
  paymentDayOfMonth: number | null | undefined,
): number {
  if (
    paymentDayOfMonth != null &&
    paymentDayOfMonth >= 1 &&
    paymentDayOfMonth <= 31
  ) {
    return paymentDayOfMonth;
  }
  return defaultPaymentDayOfMonth(startDate);
}

/** First scheduled due date on or after loan start (Korean monthly billing day). */
export function firstPaymentDueDate(
  startDate: string,
  paymentDayOfMonth?: number | null,
): string {
  const paymentDay = resolvePaymentDayOfMonth(startDate, paymentDayOfMonth);
  const [y, m] = startDate.split("-").map(Number);
  let candidate = isoUtc(y, m, clampPaymentDay(y, m, paymentDay));
  if (candidate < startDate) {
    candidate = addMonthsPreserveDay(candidate, 1, paymentDay);
  }
  return candidate;
}

export function paymentDueDateForPeriod(
  startDate: string,
  periodIndex: number,
  paymentDayOfMonth?: number | null,
): string {
  const paymentDay = resolvePaymentDayOfMonth(startDate, paymentDayOfMonth);
  const first = firstPaymentDueDate(startDate, paymentDay);
  if (periodIndex <= 0) return first;
  return addMonthsPreserveDay(first, periodIndex, paymentDay);
}

export function periodMonthFromStart(startDate: string, periodIndex: number): string {
  const due = paymentDueDateForPeriod(startDate, periodIndex);
  return due.slice(0, 7);
}

export function todayIsoDate(): string {
  const now = new Date();
  return isoUtc(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function monthsBetween(startIso: string, endIso: string): number {
  const [sy, sm] = startIso.split("-").map(Number);
  const [ey, em] = endIso.split("-").map(Number);
  return (ey - sy) * 12 + (em - sm);
}

function daysBetweenInclusiveStart(isoStart: string, isoEnd: string): number {
  const [sy, sm, sd] = isoStart.split("-").map(Number);
  const [ey, em, ed] = isoEnd.split("-").map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  return Math.max(0, Math.round((endMs - startMs) / 86_400_000));
}

function periodInterest(
  balance: number,
  annualRatePercent: number,
  interestBasis: LedgerPayoffInterestBasis,
  daysInPeriod: number,
): number {
  if (balance <= 0 || annualRatePercent <= 0) return 0;
  if (interestBasis === "monthly_12") {
    return Math.round(balance * monthlyRate(annualRatePercent));
  }
  return Math.round(
    balance * (annualRatePercent / 100) * (daysInPeriod / 365),
  );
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

function fixedMonthlyPaymentAmount(
  amortizationType: LedgerPayoffAmortizationType,
  originalPrincipal: number,
  annualRatePercent: number,
  termMonths: number,
  customMonthlyPayment: number | null,
): number {
  if (amortizationType === "custom" && customMonthlyPayment != null) {
    return Math.round(customMonthlyPayment);
  }
  if (amortizationType === "equal_principal") {
    return 0;
  }
  return calculateEqualMonthlyPayment(
    originalPrincipal,
    annualRatePercent,
    termMonths,
  );
}

export type BuildScheduleOptions = {
  originalPrincipal: number;
  currentPrincipal: number;
  annualInterestRate: number;
  termMonths: number;
  startDate: string;
  paymentDayOfMonth?: number | null;
  interestBasis?: LedgerPayoffInterestBasis;
  amortizationType: LedgerPayoffAmortizationType;
  customMonthlyPayment: number | null;
  prepaymentFeeRate: number;
  feeFreeAfterDate: string;
  payments?: LedgerPayoffPayment[];
  extraPrincipalByMonth?: Map<string, number>;
  asOfDate?: string;
  /** When true, snap balance to currentPrincipal at the as-of installment (mid-stream loans). */
  midStreamAnchor?: boolean;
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

function hasLoggedExtraPayments(payments: LedgerPayoffPayment[]): boolean {
  return payments.some((payment) => payment.extra_principal > 0);
}

function anchorPeriodIndex(
  startDate: string,
  paymentDayOfMonth: number | null | undefined,
  asOfDate: string,
  termMonths: number,
): number {
  for (let i = 0; i < termMonths && i < MAX_MONTHS; i++) {
    const due = paymentDueDateForPeriod(startDate, i, paymentDayOfMonth);
    if (due > asOfDate) return Math.max(0, i - 1);
  }
  return Math.max(0, termMonths - 1);
}

export function buildAmortizationSchedule(
  options: BuildScheduleOptions,
): AmortizationScheduleRow[] {
  const {
    originalPrincipal,
    currentPrincipal,
    annualInterestRate,
    termMonths,
    startDate,
    paymentDayOfMonth,
    interestBasis = "actual_365",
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
  const fixedPayment = fixedMonthlyPaymentAmount(
    amortizationType,
    originalPrincipal,
    annualInterestRate,
    termMonths,
    customMonthlyPayment,
  );
  const midStreamAnchor =
    options.midStreamAnchor ??
    (!hasLoggedExtraPayments(payments) &&
      currentPrincipal < originalPrincipal);
  const anchorIndex = midStreamAnchor
    ? anchorPeriodIndex(startDate, paymentDayOfMonth, asOfDate, termMonths)
    : -1;

  let prevAccrualDate = startDate;

  for (let i = 0; i < termMonths && balance > 0 && i < MAX_MONTHS; i++) {
    const paymentDueDate = paymentDueDateForPeriod(
      startDate,
      i,
      paymentDayOfMonth,
    );
    const periodMonth = paymentDueDate.slice(0, 7);
    const override = overrides.get(periodMonth);
    const extra =
      extras.get(periodMonth) ??
      (options.extraPrincipalByMonth?.get(periodMonth) ?? 0);

    let interest: number;
    let principal: number;
    let payment: number;
    let prepaymentFee = 0;
    let note: string | null = null;

    const daysInPeriod = daysBetweenInclusiveStart(
      prevAccrualDate,
      paymentDueDate,
    );

    if (override) {
      interest = Math.round(override.interest_amount);
      principal = Math.round(override.principal_amount);
      payment = principal + interest;
      note = override.note;
    } else if (amortizationType === "equal_principal") {
      const principalSlice = Math.round(originalPrincipal / termMonths);
      interest = periodInterest(
        balance,
        annualInterestRate,
        interestBasis,
        daysInPeriod,
      );
      principal = Math.min(principalSlice, balance);
      payment = principal + interest;
    } else {
      interest = periodInterest(
        balance,
        annualInterestRate,
        interestBasis,
        daysInPeriod,
      );
      payment = fixedPayment;
      principal = Math.min(Math.max(payment - interest, 0), balance);
      if (principal + interest !== payment && balance >= payment - interest) {
        payment = principal + interest;
      }
    }

    if (extra > 0) {
      prepaymentFee = calculatePrepaymentFee(
        extra,
        prepaymentFeeRate,
        paymentDueDate,
        startDate,
        feeFreeAfterDate,
      );
    }

    let totalPrincipal = Math.min(principal + extra, balance);
    balance = Math.max(balance - totalPrincipal, 0);

    if (anchorIndex >= 0 && i === anchorIndex) {
      balance = Math.max(currentPrincipal - (extra > 0 ? extra : 0), 0);
    }

    prevAccrualDate = paymentDueDate;

    rows.push({
      periodIndex: i,
      periodMonth,
      paymentDueDate,
      payment: payment + extra,
      principal: totalPrincipal,
      interest,
      extraPrincipal: extra,
      prepaymentFee,
      endingBalance: Math.round(balance),
      isActual: paymentDueDate <= asOfDate,
      isPast: paymentDueDate < asOfDate,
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

function scheduleOptionsFromLoan(
  loan: Pick<
    LedgerPayoffLoan,
    | "original_principal"
    | "current_principal"
    | "annual_interest_rate"
    | "term_months"
    | "start_date"
    | "payment_day_of_month"
    | "interest_basis"
    | "amortization_type"
    | "custom_monthly_payment"
    | "prepayment_fee_rate"
    | "fee_free_after_date"
  >,
  payments: LedgerPayoffPayment[] = [],
  asOfDate?: string,
  extraPrincipalByMonth?: Map<string, number>,
): BuildScheduleOptions {
  return {
    originalPrincipal: loan.original_principal,
    currentPrincipal: loan.current_principal,
    annualInterestRate: loan.annual_interest_rate,
    termMonths: loan.term_months,
    startDate: loan.start_date,
    paymentDayOfMonth: loan.payment_day_of_month,
    interestBasis: loan.interest_basis ?? "actual_365",
    amortizationType: loan.amortization_type,
    customMonthlyPayment: loan.custom_monthly_payment,
    prepaymentFeeRate: loan.prepayment_fee_rate,
    feeFreeAfterDate: loan.fee_free_after_date,
    payments,
    extraPrincipalByMonth,
    asOfDate,
  };
}

export function balanceOnOriginalScheduleAt(
  loan: Pick<
    LedgerPayoffLoan,
    | "original_principal"
    | "current_principal"
    | "annual_interest_rate"
    | "term_months"
    | "start_date"
    | "payment_day_of_month"
    | "interest_basis"
    | "amortization_type"
    | "custom_monthly_payment"
    | "prepayment_fee_rate"
    | "fee_free_after_date"
  >,
  asOfDate: string = todayIsoDate(),
): number {
  const schedule = buildAmortizationSchedule({
    ...scheduleOptionsFromLoan(loan, [], asOfDate),
    payments: [],
    midStreamAnchor: false,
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
  return buildAmortizationSchedule(
    scheduleOptionsFromLoan(loan, payments, asOfDate),
  );
}

export function computePayoffInsights(
  loan: LedgerPayoffLoan,
  payments: LedgerPayoffPayment[],
  asOfDate: string = todayIsoDate(),
): LoanPayoffInsights {
  const loggedExtras = hasLoggedExtraPayments(payments);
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
    ...scheduleOptionsFromLoan(loan, [], asOfDate),
    midStreamAnchor: !loggedExtras,
  });

  const actualSchedule = buildScheduleWithActualPayments(loan, payments, asOfDate);
  const baselineDebtFreeMonth = debtFreeMonth(baselineSchedule);
  const acceleratedDebtFreeMonth = debtFreeMonth(actualSchedule);

  let monthsAhead = 0;
  if (loggedExtras) {
    if (baselineDebtFreeMonth && acceleratedDebtFreeMonth) {
      monthsAhead = monthsBetween(
        acceleratedDebtFreeMonth + "-01",
        baselineDebtFreeMonth + "-01",
      );
    } else if (baselineBalance > loan.current_principal) {
      const progressGap = baselineBalance - loan.current_principal;
      const avgPrincipalPerMonth =
        loan.original_principal / Math.max(loan.term_months, 1);
      monthsAhead =
        avgPrincipalPerMonth > 0 ? progressGap / avgPrincipalPerMonth : 0;
    }
  }

  const todayYm = asOfDate.slice(0, 7);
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
    ...scheduleOptionsFromLoan(loan, payments, paymentDate, extraMap),
    currentPrincipal: Math.max(loan.current_principal - extraPrincipal, 0),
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
          ...scheduleOptionsFromLoan(loan, payments, paymentDate, extraMap),
          currentPrincipal: Math.max(
            loan.current_principal - extraPrincipal - reapplyExtra,
            0,
          ),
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