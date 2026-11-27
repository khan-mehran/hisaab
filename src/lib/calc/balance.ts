import { round2 } from "@/lib/currency";

/** Totals for one month, all in QAR. */
export type MonthTotals = {
  expensesQar: number;
  sentQar: number;
  personalSavingsQar: number;
  familySavingsQar: number;
  /** Side income received on top of the salary. */
  sideIncomeQar: number;
  /** Debts given in QAR: money lent out of the balance. */
  lentQar: number;
  /** QAR received back for debts given. */
  lentBackQar: number;
  /** Part of expensesQar paid in cash: comes out of cash in hand, not the card. */
  cashExpensesQar: number;
  /** QAR withdrawn from the card as cash. */
  withdrawnQar: number;
};

export type IncomeLike = { month: string; amount_qar: number };

/**
 * Balance (card) = Salary + Side income - Card expenses - Sent - Personal Savings
 *                  - Family Savings - Lent in QAR + Received back in QAR - Withdrawn.
 * Before any salary is saved the balance is 0 (business rule 2).
 */
export function computeBalance(salaryQar: number | null, totals: MonthTotals): number {
  if (salaryQar == null) return 0;
  return round2(
    salaryQar +
      totals.sideIncomeQar -
      (totals.expensesQar - totals.cashExpensesQar) -
      totals.withdrawnQar -
      totals.sentQar -
      totals.personalSavingsQar -
      totals.familySavingsQar -
      totals.lentQar +
      totals.lentBackQar,
  );
}

/** Zakat is 2.5% of the salary. Informational: not deducted from the balance. */
/** Cash in hand: withdrawn from the card minus expenses paid in cash. */
export function computeCash(totals: MonthTotals): number {
  return round2(totals.withdrawnQar - totals.cashExpensesQar);
}

export function computeZakat(salaryQar: number): number {
  return round2(salaryQar * 0.025);
}

/**
 * Salary for a month: the most recent income saved for that month or any
 * earlier month, so a salary keeps applying until it is changed.
 */
export function salaryForMonth<T extends IncomeLike>(incomes: T[], month: string): T | null {
  const target = `${month.slice(0, 7)}-01`;
  let best: T | null = null;
  for (const income of incomes) {
    if (income.month <= target && (!best || income.month > best.month)) best = income;
  }
  return best;
}

/**
 * Every salary deposited up to and including a month. Salaries add up: money
 * left from one month stays in the balance when the next salary arrives.
 * `firstMonth` (YYYY-MM) is where the running balance starts.
 */
export function depositedSalaries(incomes: IncomeLike[], month: string): { totalQar: number; firstMonth: string } | null {
  const target = `${month.slice(0, 7)}-01`;
  const upTo = incomes.filter((i) => i.month <= target);
  if (upTo.length === 0) return null;
  return {
    totalQar: round2(upTo.reduce((s, i) => s + Number(i.amount_qar), 0)),
    firstMonth: upTo.reduce((min, i) => (i.month < min ? i.month : min), upTo[0].month).slice(0, 7),
  };
}

export const EMPTY_TOTALS: MonthTotals = {
  expensesQar: 0,
  sentQar: 0,
  personalSavingsQar: 0,
  familySavingsQar: 0,
  sideIncomeQar: 0,
  lentQar: 0,
  lentBackQar: 0,
  cashExpensesQar: 0,
  withdrawnQar: 0,
};

export type TotalsRow = {
  expenses_qar: number | null;
  sent_qar: number | null;
  personal_savings_qar: number | null;
  family_savings_qar: number | null;
  side_income_qar: number | null;
  lent_qar?: number | null;
  lent_back_qar?: number | null;
  cash_expenses_qar?: number | null;
  withdrawn_qar?: number | null;
};

/**
 * Add up monthly_totals rows. A carried-over salary is spent across every
 * month since it was saved, so the balance sums all of those months.
 */
export function sumTotals(rows: TotalsRow[]): MonthTotals {
  return rows.reduce<MonthTotals>(
    (t, r) => ({
      expensesQar: round2(t.expensesQar + Number(r.expenses_qar ?? 0)),
      sentQar: round2(t.sentQar + Number(r.sent_qar ?? 0)),
      personalSavingsQar: round2(t.personalSavingsQar + Number(r.personal_savings_qar ?? 0)),
      familySavingsQar: round2(t.familySavingsQar + Number(r.family_savings_qar ?? 0)),
      sideIncomeQar: round2(t.sideIncomeQar + Number(r.side_income_qar ?? 0)),
      lentQar: round2(t.lentQar + Number(r.lent_qar ?? 0)),
      lentBackQar: round2(t.lentBackQar + Number(r.lent_back_qar ?? 0)),
      cashExpensesQar: round2(t.cashExpensesQar + Number(r.cash_expenses_qar ?? 0)),
      withdrawnQar: round2(t.withdrawnQar + Number(r.withdrawn_qar ?? 0)),
    }),
    EMPTY_TOTALS,
  );
}
