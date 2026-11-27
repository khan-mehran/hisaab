import { z } from "zod";
import { CURRENCIES, parseAmount } from "@/lib/currency";
import { ISO_DATE, ISO_MONTH } from "@/lib/dates";

/**
 * Entity schemas shared by client forms and server actions. Form inputs are
 * strings; each schema accepts strings or numbers and outputs clean values.
 */

const MAX_AMOUNT = 999_999_999_999;

const amountInput = z.union([z.string(), z.number()]);

/** Required amount greater than 0, e.g. "1,500.50" -> 1500.5. */
export const amount = amountInput
  .transform((v) => parseAmount(v))
  .pipe(
    z
      .number({ error: "Enter a valid amount" })
      .positive({ error: "Must be more than 0" })
      .max(MAX_AMOUNT, { error: "Amount is too large" }),
  );

/** Optional amount; empty means 0. */
export const optionalAmount = amountInput
  .optional()
  .transform((v) => (v === undefined || v === "" ? 0 : parseAmount(v)))
  .pipe(
    z
      .number({ error: "Enter a valid amount" })
      .min(0, { error: "Can't be negative" })
      .max(MAX_AMOUNT, { error: "Amount is too large" }),
  );

export const isoDate = z.string().regex(ISO_DATE, { error: "Pick a date" });

/** Accepts "YYYY-MM" (month input) or a full date and returns the 1st of the month. */
export const monthDate = z
  .string()
  .refine((v) => ISO_MONTH.test(v) || ISO_DATE.test(v), { error: "Pick a month" })
  .transform((v) => `${v.slice(0, 7)}-01`);

const text = (label: string, max: number) =>
  z.string().trim().min(1, { error: `Enter ${label}` }).max(max, { error: `${label} is too long` });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: "Too long" })
    .optional()
    .transform((v) => (v ? v : null));

export const BANKS = ["BAHL", "HBL", "ABL"] as const;
export const BANK_NAMES: Record<(typeof BANKS)[number], string> = {
  BAHL: "Bank AL Habib",
  HBL: "Habib Bank",
  ABL: "Allied Bank",
};
export const bank = z.enum(BANKS, { error: "Choose a bank" });

export const RELATIONS = ["Father", "Mother", "My Family", "Brother"] as const;
export const RELATIONSHIPS = ["Relative", "Neighbour", "Other"] as const;
export const EXPENSE_CATEGORIES = ["Room rent", "Transport", "Food", "Other"] as const;

// ---------------------------------------------------------------------------

export const PAID_FROM = ["card", "cash"] as const;

export const expenseSchema = z
  .object({
    period: z.enum(["daily", "weekly", "monthly"]),
    date_from: z.string().refine((v) => ISO_DATE.test(v) || ISO_MONTH.test(v), { error: "Pick a date" }),
    date_to: z.string().optional(),
    category: text("a category", 60),
    amount_qar: amount,
    reason: optionalText(500),
    paid_from: z.enum(PAID_FROM, { error: "Choose card or cash" }).default("card"),
  })
  .superRefine((d, ctx) => {
    if (d.period === "weekly") {
      if (!d.date_to || !ISO_DATE.test(d.date_to)) {
        ctx.addIssue({ code: "custom", path: ["date_to"], message: "Pick the end date" });
      } else if (d.date_to < d.date_from) {
        ctx.addIssue({ code: "custom", path: ["date_to"], message: "End date is before start date" });
      }
    }
  })
  .transform((d) => ({
    ...d,
    // Monthly rows store the 1st of the month; only weekly rows keep date_to.
    date_from: d.period === "monthly" ? `${d.date_from.slice(0, 7)}-01` : d.date_from,
    date_to: d.period === "weekly" ? d.date_to! : null,
  }));

/** Optional QAR->PKR rate; blank means "use today's rate" (or keep the saved one). */
export const optionalRate = amountInput
  .optional()
  .transform((v) => (v === undefined || v === "" ? undefined : parseAmount(v)))
  .pipe(
    z
      .number({ error: "Enter a valid rate" })
      .positive({ error: "Must be more than 0" })
      .max(10_000, { error: "Rate is too large" })
      .optional(),
  );

export const sendSchema = z.object({
  sent_date: isoDate,
  amount_qar: amount,
  bank,
  rate_qar_pkr: optionalRate,
});

/**
 * PKR amounts to add to a send's pools, or to set them to when correcting.
 * What is left of the send is the family portion.
 */
export const allocationSchema = z.object({
  mode: z.enum(["add", "set"]),
  send_id: z.uuid({ error: "Choose a send" }),
  charity_pkr: optionalAmount,
  debt_pkr: optionalAmount,
  installments_pkr: optionalAmount,
  others_pkr: optionalAmount,
});

export const familyTransferSchema = z.object({
  transfer_date: isoDate,
  relation: z.enum(RELATIONS, { error: "Choose a relation" }),
  amount_pkr: amount,
});

export const charitySchema = z.object({
  entry_date: isoDate,
  name: text("a name", 100),
  amount_pkr: amount,
  relationship: z.enum(RELATIONSHIPS, { error: "Choose a relationship" }),
});

export const personName = text("a name", 100);

/**
 * New debt. Either an existing person (person_id, e.g. "Add more" on the
 * person page or after confirming "same person") or a name to look up/create.
 * The amount may be typed in any currency; the server stores it in PKR.
 */
export const debtCreateSchema = z
  .object({
    kind: z.enum(["taken", "given"]),
    debt_date: isoDate,
    amount,
    currency: z.enum(CURRENCIES as ["QAR", "PKR", "USD"]).default("PKR"),
    note: optionalText(500),
    person_id: z.uuid().optional(),
    person_name: z.string().trim().max(100, { error: "Name is too long" }).optional(),
  })
  .refine((d) => d.person_id || d.person_name, { path: ["person_name"], error: "Enter a name" });

/**
 * Editing one debt entry (the person, kind and currency stay the same).
 * The amount is in QAR for an entry made in QAR, otherwise in PKR.
 */
export const debtUpdateSchema = z.object({
  debt_date: isoDate,
  amount,
  note: optionalText(500),
});

/**
 * A payment to (taken) or from (given) a person, across all their debts.
 * The amount may be typed in any currency; the server stores it in PKR.
 */
export const debtPaymentSchema = z.object({
  person_id: z.uuid(),
  kind: z.enum(["taken", "given"]),
  paid_on: isoDate,
  amount,
  currency: z.enum(CURRENCIES as ["QAR", "PKR", "USD"]).default("PKR"),
});

export const installmentSchema = z.object({
  entry_date: isoDate,
  title: text("a title", 100),
  amount_pkr: amount,
  note: optionalText(500),
});

export const otherEntrySchema = z.object({
  entry_date: isoDate,
  label: text("a label", 100),
  amount_pkr: amount,
});

export const otherBatchSchema = z.object({
  entry_date: isoDate,
  items: z
    .array(z.object({ label: text("a label", 100), amount_pkr: amount }))
    .min(1, { error: "Add at least one row" })
    .max(30, { error: "Too many rows" }),
});

export const savingsSchema = z.object({
  kind: z.enum(["personal", "family"]),
  saved_date: isoDate,
  amount_qar: amount,
  bank,
});

export const incomeSchema = z.object({
  month: monthDate,
  amount,
  currency: z.enum(CURRENCIES as ["QAR", "PKR", "USD"]),
});

/**
 * Dashboard deposit: the month's salary and/or a side income in QAR.
 * The salary may be left blank when only side income is being added.
 */
export const depositSchema = z
  .object({
    month: monthDate,
    salary: optionalAmount,
    currency: z.enum(CURRENCIES as ["QAR", "PKR", "USD"]),
    has_side_income: z.boolean(),
    side_amount_qar: optionalAmount,
    side_reason: z.string().trim().max(200, { error: "Reason is too long" }).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.has_side_income) {
      if (v.side_amount_qar <= 0) ctx.addIssue({ code: "custom", path: ["side_amount_qar"], message: "Enter the side income" });
      if (!v.side_reason) ctx.addIssue({ code: "custom", path: ["side_reason"], message: "Say where this income came from" });
    } else if (v.salary <= 0) {
      ctx.addIssue({ code: "custom", path: ["salary"], message: "Enter your salary" });
    }
  });

/** Cash taken out of the card, always in QAR. */
export const withdrawalSchema = z.object({
  withdrawal_date: isoDate,
  amount_qar: amount,
  note: z.string().trim().max(200, { error: "Note is too long" }).optional(),
});

export const settingsSchema = z.object({
  salary_currency: z.enum(CURRENCIES as ["QAR", "PKR", "USD"]),
  number_locale: z.enum(["en-US", "en-IN"]),
});

export type ExpenseInput = z.input<typeof expenseSchema>;
export type DebtCreateInput = z.input<typeof debtCreateSchema>;
export type DebtUpdateInput = z.input<typeof debtUpdateSchema>;
export type DebtPaymentInput = z.input<typeof debtPaymentSchema>;
export type SendInput = z.input<typeof sendSchema>;
export type AllocationInput = z.input<typeof allocationSchema>;
export type OtherBatchInput = z.input<typeof otherBatchSchema>;
export type IncomeInput = z.input<typeof incomeSchema>;
export type DepositInput = z.input<typeof depositSchema>;
export type WithdrawalInput = z.input<typeof withdrawalSchema>;
export type SettingsInput = z.input<typeof settingsSchema>;
