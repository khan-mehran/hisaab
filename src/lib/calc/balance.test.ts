import { describe, expect, it } from "vitest";
import { computeBalance, computeCash, computeZakat, depositedSalaries, EMPTY_TOTALS, salaryForMonth, sumTotals } from "./balance";

describe("computeBalance", () => {
  it("is 0 before any salary is saved, even with spending", () => {
    expect(computeBalance(null, { ...EMPTY_TOTALS, expensesQar: 300 })).toBe(0);
  });

  it("equals the salary when nothing has been spent", () => {
    expect(computeBalance(5000, EMPTY_TOTALS)).toBe(5000);
  });

  it("subtracts expenses, sends and both savings", () => {
    const totals = { ...EMPTY_TOTALS, expensesQar: 1200, sentQar: 1500, personalSavingsQar: 500, familySavingsQar: 250.5 };
    expect(computeBalance(5000, totals)).toBe(1549.5);
  });

  it("adds side income to the salary", () => {
    expect(computeBalance(5000, { ...EMPTY_TOTALS, sideIncomeQar: 750, sentQar: 1500 })).toBe(4250);
  });

  it("subtracts QAR lent out and adds back what was received", () => {
    expect(computeBalance(5000, { ...EMPTY_TOTALS, lentQar: 200 })).toBe(4800);
    expect(computeBalance(5000, { ...EMPTY_TOTALS, lentQar: 200, lentBackQar: 50 })).toBe(4850);
    expect(computeBalance(5000, { ...EMPTY_TOTALS, lentQar: 200, lentBackQar: 200 })).toBe(5000);
  });

  it("acceptance: a 1500 QAR send reduces a 5000 salary by exactly 1500", () => {
    expect(computeBalance(5000, { ...EMPTY_TOTALS, sentQar: 1500 })).toBe(3500);
  });

  it("can go negative when spending exceeds salary", () => {
    expect(computeBalance(1000, { ...EMPTY_TOTALS, expensesQar: 1200.25 })).toBe(-200.25);
  });

  it("avoids floating point drift", () => {
    expect(computeBalance(0.3, { ...EMPTY_TOTALS, expensesQar: 0.1, sentQar: 0.2 })).toBe(0);
  });
});

describe("computeZakat", () => {
  it("is 2.5% of the salary", () => {
    expect(computeZakat(10000)).toBe(250);
  });

  it("rounds to 2 decimals", () => {
    expect(computeZakat(12345.67)).toBe(308.64);
  });
});

describe("salaryForMonth", () => {
  const incomes = [
    { month: "2026-08-01", amount_qar: 4500 },
    { month: "2026-10-01", amount_qar: 5000 },
  ];

  it("uses the salary saved for that month", () => {
    expect(salaryForMonth(incomes, "2026-10")?.amount_qar).toBe(5000);
  });

  it("carries the latest earlier salary forward", () => {
    expect(salaryForMonth(incomes, "2026-09")?.amount_qar).toBe(4500);
    expect(salaryForMonth(incomes, "2027-01")?.amount_qar).toBe(5000);
  });

  it("returns null before the first salary", () => {
    expect(salaryForMonth(incomes, "2026-07")).toBeNull();
    expect(salaryForMonth([], "2026-10")).toBeNull();
  });
});

describe("sumTotals", () => {
  it("adds sends from every month since the salary", () => {
    const row = { expenses_qar: 0, sent_qar: 0, personal_savings_qar: 0, family_savings_qar: 0, side_income_qar: 0 };
    const totals = sumTotals([{ ...row, sent_qar: 5000 }, { ...row, sent_qar: 1800 }]);
    expect(totals.sentQar).toBe(6800);
    expect(computeBalance(10000, totals)).toBe(3200);
  });

  it("adds side income from every month since the salary", () => {
    const row = { expenses_qar: 0, sent_qar: 0, personal_savings_qar: 0, family_savings_qar: 0, side_income_qar: 0 };
    expect(sumTotals([{ ...row, side_income_qar: 300 }, { ...row, side_income_qar: 200.5 }]).sideIncomeQar).toBe(500.5);
  });

  it("adds QAR lent and received back, and treats missing columns as 0", () => {
    const row = { expenses_qar: 0, sent_qar: 0, personal_savings_qar: 0, family_savings_qar: 0, side_income_qar: 0 };
    const totals = sumTotals([{ ...row, lent_qar: 200 }, { ...row, lent_back_qar: 75 }, row]);
    expect(totals).toMatchObject({ lentQar: 200, lentBackQar: 75 });
  });

  it("is empty for no rows", () => {
    expect(sumTotals([])).toEqual(EMPTY_TOTALS);
  });
});

describe("depositedSalaries", () => {
  const incomes = [
    { month: "2026-10-01", amount_qar: 10000 },
    { month: "2026-11-01", amount_qar: 10000 },
  ];

  it("adds every salary up to the month, so leftovers carry forward", () => {
    expect(depositedSalaries(incomes, "2026-11")).toEqual({ totalQar: 20000, firstMonth: "2026-10" });
    expect(depositedSalaries(incomes, "2026-10")).toEqual({ totalQar: 10000, firstMonth: "2026-10" });
  });

  it("returns null before the first salary", () => {
    expect(depositedSalaries(incomes, "2026-09")).toBeNull();
  });

  it("acceptance: 2115.99 left + 10,000 salary + 1,300 side income = 13,415.99", () => {
    const spent = { ...EMPTY_TOTALS, expensesQar: 1084.01, sentQar: 6800, sideIncomeQar: 1300 };
    expect(computeBalance(depositedSalaries(incomes, "2026-11")!.totalQar, spent)).toBe(13415.99);
  });
});

describe("cash", () => {
  it("a 50 QAR withdrawal leaves the card balance and becomes cash", () => {
    const totals = { ...EMPTY_TOTALS, withdrawnQar: 50 };
    expect(computeBalance(1000, totals)).toBe(950);
    expect(computeCash(totals)).toBe(50);
  });

  it("cash expenses come out of cash, card expenses out of the balance", () => {
    const totals = { ...EMPTY_TOTALS, withdrawnQar: 50, expensesQar: 100, cashExpensesQar: 30 };
    expect(computeBalance(1000, totals)).toBe(880);
    expect(computeCash(totals)).toBe(20);
  });
});
