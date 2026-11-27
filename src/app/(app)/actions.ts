"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getRate, RATE_CACHE_TAG } from "@/lib/rates/get-rate";
import { formatMoney, round2, toPkr, toQar } from "@/lib/currency";
import { nextPartQar } from "@/lib/calc/pools";
import { lockedQarRate, qarPaymentPkr } from "@/lib/calc/debts";
import { phoneToEmail, toE164 } from "@/lib/phone";
import { DELETABLE, ENTITIES, type DeletableTable, type EntityInput, type EntityName } from "@/lib/entities";
import { dbFail, fail, validationFail, type ActionResult } from "@/lib/action-result";
import { isHistorySection, type HistorySection } from "@/lib/history";
import {
  allocationSchema,
  debtCreateSchema,
  debtPaymentSchema,
  debtUpdateSchema,
  incomeSchema,
  depositSchema,
  withdrawalSchema,
  otherBatchSchema,
  personName,
  sendSchema,
  settingsSchema,
  type AllocationInput,
  type DebtCreateInput,
  type DebtPaymentInput,
  type DebtUpdateInput,
  type IncomeInput,
  type DepositInput,
  type WithdrawalInput,
  type OtherBatchInput,
  type SendInput,
  type SettingsInput,
} from "@/lib/validation/schemas";
import {
  changePinSchema,
  profileSchema,
  type ChangePinInput,
  type ProfileInput,
} from "@/lib/validation/auth";
import { attemptDelay, lockRemaining, recordFailure, recordSuccess, sleep } from "@/lib/auth/rate-limit";

/**
 * All writes go through these server actions: input is validated with zod
 * on the server, Row Level Security scopes every query to the caller, and
 * errors are mapped to friendly messages.
 */

const SESSION_EXPIRED = "Your session has expired. Please sign in again.";

/** Supabase client plus the signed-in user's id, or null when signed out. */
async function session() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  return userId ? { supabase, userId, email: data.claims.email as string | undefined } : null;
}

const uuid = z.uuid();

// The generic actions work across tables whose types differ, so the typed
// client is narrowed to a loose shape here. Inputs are still zod-validated.
type LooseTable = {
  insert(values: unknown): PromiseLike<{ error: import("@supabase/supabase-js").PostgrestError | null }>;
  update(values: unknown): {
    eq(column: string, value: string): PromiseLike<{ error: import("@supabase/supabase-js").PostgrestError | null; count: number | null }>;
  };
  delete(options?: { count: "exact" }): {
    eq(column: string, value: string): PromiseLike<{ error: import("@supabase/supabase-js").PostgrestError | null; count: number | null }>;
    in(column: string, values: string[]): PromiseLike<{ error: import("@supabase/supabase-js").PostgrestError | null }>;
  };
};

// ---------------------------------------------------------------------------
// Generic create / update / delete
// ---------------------------------------------------------------------------

export async function saveEntity<E extends EntityName>(
  entity: E,
  input: EntityInput<E>,
  id?: string,
): Promise<ActionResult> {
  if (!(entity in ENTITIES)) return fail("Unknown record type.");
  if (id !== undefined && !uuid.safeParse(id).success) return fail("Invalid record.");

  const parsed = ENTITIES[entity].safeParse(input);
  if (!parsed.success) return validationFail(parsed.error);

  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);

  const table = s.supabase.from(entity) as unknown as LooseTable;
  const { error } = id ? await table.update(parsed.data).eq("id", id) : await table.insert(parsed.data);
  return error ? dbFail(error, `save ${entity}`) : { ok: true };
}

/** Permanently delete several rows of one table (History's "Delete all"). */
export async function deleteEntities(table: DeletableTable, ids: string[]): Promise<ActionResult> {
  if (!(DELETABLE as readonly string[]).includes(table)) return fail("Unknown record type.");
  if (!ids.length || ids.length > 1000 || !ids.every((id) => uuid.safeParse(id).success)) return fail("Invalid records.");

  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);

  const { error } = await (s.supabase.from(table) as unknown as LooseTable).delete().in("id", ids);
  return error ? dbFail(error, `delete many ${table}`) : { ok: true };
}

export async function deleteEntity(table: DeletableTable, id: string): Promise<ActionResult> {
  if (!(DELETABLE as readonly string[]).includes(table)) return fail("Unknown record type.");
  if (!uuid.safeParse(id).success) return fail("Invalid record.");

  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);

  const { error, count } = await (s.supabase.from(table) as unknown as LooseTable)
    .delete({ count: "exact" })
    .eq("id", id);
  if (error) return dbFail(error, `delete ${table}`);
  return count === 0 ? fail("That entry no longer exists.") : { ok: true };
}

// ---------------------------------------------------------------------------
// Sends: the exchange rate is locked when the send is created, either the
// rate the user actually got or the live rate
// ---------------------------------------------------------------------------

export async function saveSend(input: SendInput, id?: string): Promise<ActionResult> {
  if (id !== undefined && !uuid.safeParse(id).success) return fail("Invalid record.");
  const parsed = sendSchema.safeParse(input);
  if (!parsed.success) return validationFail(parsed.error);
  const { rate_qar_pkr: customRate, ...values } = parsed.data;

  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);

  if (id) {
    const { data: send, error: loadError } = await s.supabase
      .from("sends")
      .select("rate_qar_pkr, charity_qar, debt_qar, installments_qar, others_qar")
      .eq("id", id)
      .maybeSingle();
    if (loadError) return dbFail(loadError, "load send");
    if (!send) return fail("That entry no longer exists.");

    // Correcting the rate keeps each pool's PKR amount, which is what was entered.
    const oldRate = Number(send.rate_qar_pkr);
    const rescale = customRate !== undefined && customRate !== oldRate;
    const part = (qar: number) => round2((Number(qar) * oldRate) / customRate!);
    const { error } = await s.supabase
      .from("sends")
      .update(
        rescale
          ? {
              ...values,
              rate_qar_pkr: customRate,
              charity_qar: part(send.charity_qar),
              debt_qar: part(send.debt_qar),
              installments_qar: part(send.installments_qar),
              others_qar: part(send.others_qar),
            }
          : values,
      )
      .eq("id", id);
    return error ? dbFail(error, "update send") : { ok: true };
  }

  const rate = customRate ?? (await getRate())?.qarPkr;
  if (!rate) return fail("Exchange rate is unavailable right now. Enter the rate you got, or try again shortly.");

  const { error } = await s.supabase.from("sends").insert({ ...values, rate_qar_pkr: rate });
  return error ? dbFail(error, "insert send") : { ok: true };
}

/**
 * Add to a send's pools, or correct them. Amounts arrive in PKR and are stored
 * in QAR at the send's locked rate. The database rejects parts above the
 * send's amount.
 */
export async function saveAllocation(input: AllocationInput): Promise<ActionResult> {
  const parsed = allocationSchema.safeParse(input);
  if (!parsed.success) return validationFail(parsed.error);

  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);

  const { mode, send_id, charity_pkr, debt_pkr, installments_pkr, others_pkr } = parsed.data;
  const { data: send, error: loadError } = await s.supabase
    .from("sends")
    .select("rate_qar_pkr, charity_qar, debt_qar, installments_qar, others_qar")
    .eq("id", send_id)
    .maybeSingle();
  if (loadError) return dbFail(loadError, "load send");
  if (!send) return fail("That entry no longer exists.");

  const next = (current: number, pkr: number) => nextPartQar(mode, Number(current), pkr, Number(send.rate_qar_pkr));
  const { error } = await s.supabase
    .from("sends")
    .update({
      charity_qar: next(send.charity_qar, charity_pkr),
      debt_qar: next(send.debt_qar, debt_pkr),
      installments_qar: next(send.installments_qar, installments_pkr),
      others_qar: next(send.others_qar, others_pkr),
    })
    .eq("id", send_id);
  return error ? dbFail(error, "update allocation") : { ok: true };
}

// ---------------------------------------------------------------------------
// Others: several label/amount rows saved together
// ---------------------------------------------------------------------------

export async function saveOthersBatch(input: OtherBatchInput): Promise<ActionResult> {
  const parsed = otherBatchSchema.safeParse(input);
  if (!parsed.success) return validationFail(parsed.error);

  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);

  const batchId = crypto.randomUUID();
  const rows = parsed.data.items.map((item) => ({
    entry_date: parsed.data.entry_date,
    batch_id: batchId,
    label: item.label,
    amount_pkr: item.amount_pkr,
  }));
  const { error } = await s.supabase.from("other_entries").insert(rows);
  return error ? dbFail(error, "insert others batch") : { ok: true };
}

// ---------------------------------------------------------------------------
// Debts: grouped by person. Payments live on the person, not on one debt.
// ---------------------------------------------------------------------------

/** Names match ignoring case and surrounding spaces, like the database index. */
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export type SaveDebtResult = ActionResult<{
  /** Set when the name matches an existing person and the user must confirm. */
  confirm?: { personId: string; name: string };
  personId?: string;
}>;

/**
 * Add a debt. With a name that already exists, nothing is saved and the
 * caller is asked to confirm it's the same person (then call again with
 * person_id). A new name creates the person first.
 */
export async function saveDebt(input: DebtCreateInput): Promise<SaveDebtResult> {
  const parsed = debtCreateSchema.safeParse(input);
  if (!parsed.success) return validationFail(parsed.error);

  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);

  const { person_id, person_name, amount, currency, ...debt } = parsed.data;
  let personId = person_id;

  // Debts are kept in PKR; other currencies are converted at today's rate.
  // A QAR amount is also stored as typed (it comes out of the Qatar balance);
  // a USD amount is kept in the note.
  let amountPkr = amount;
  if (currency !== "PKR") {
    const rate = await getRate();
    if (!rate) return fail("Exchange rate is unavailable right now. Enter the amount in PKR, or try again shortly.");
    amountPkr = toPkr(amount, currency, rate);
    if (currency === "USD") {
      const entered = `Entered as ${formatMoney(amount, currency)} (1 USD = Rs ${round2(amountPkr / amount)})`;
      const note = debt.note ? `${debt.note} · ${entered}` : entered;
      if (note.length <= 500) debt.note = note;
    }
  }
  const amountQar = currency === "QAR" ? round2(amount) : null;

  if (!personId) {
    const name = person_name!.replace(/\s+/g, " ").trim();
    const { data: people, error } = await s.supabase.from("debt_people").select("id, name");
    if (error) return dbFail(error, "load people");

    const existing = people.find((p) => sameName(p.name, name));
    if (existing) return { ok: true, data: { confirm: { personId: existing.id, name: existing.name } } };

    const { data: created, error: createError } = await s.supabase
      .from("debt_people")
      .insert({ name })
      .select("id")
      .single();
    if (createError) {
      if (createError.code === "23505") return fail("That name was just added. Please try again.");
      return dbFail(createError, "create person");
    }
    personId = created.id;
  }

  const { error } = await s.supabase
    .from("debts")
    .insert({ ...debt, amount_pkr: amountPkr, amount_qar: amountQar, person_id: personId });
  return error ? dbFail(error, "insert debt") : { ok: true, data: { personId } };
}

export async function updateDebt(id: string, input: DebtUpdateInput): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return fail("Invalid record.");
  const parsed = debtUpdateSchema.safeParse(input);
  if (!parsed.success) return validationFail(parsed.error);

  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);

  const { data: debt, error: loadError } = await s.supabase
    .from("debts")
    .select("amount_pkr, amount_qar")
    .eq("id", id)
    .maybeSingle();
  if (loadError) return dbFail(loadError, "load debt");
  if (!debt) return fail("That entry no longer exists.");

  // A QAR entry is edited in QAR and keeps the rate it was saved at.
  const { amount, ...values } = parsed.data;
  const amounts =
    debt.amount_qar == null
      ? { amount_pkr: amount }
      : { amount_qar: round2(amount), amount_pkr: round2((amount * Number(debt.amount_pkr)) / Number(debt.amount_qar)) };

  const { error } = await s.supabase.from("debts").update({ ...values, ...amounts }).eq("id", id);
  return error ? dbFail(error, "update debt") : { ok: true };
}

/**
 * Record or edit a payment. Stored in PKR like the rest of the debt ledger.
 * A QAR amount is also stored as typed: money received back for a debt you
 * gave returns to the Qatar balance. It is valued at the rate the person's
 * QAR debts were saved at, so paying back the same QAR clears the same PKR.
 */
export async function saveDebtPayment(input: DebtPaymentInput, id?: string): Promise<ActionResult> {
  if (id !== undefined && !uuid.safeParse(id).success) return fail("Invalid record.");
  const parsed = debtPaymentSchema.safeParse(input);
  if (!parsed.success) return validationFail(parsed.error);

  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);

  const { amount, currency, ...values } = parsed.data;
  let amountPkr = amount;

  if (currency === "QAR") {
    const [debts, payments] = await Promise.all([
      s.supabase.from("debts").select("amount_pkr, amount_qar").eq("person_id", values.person_id).eq("kind", values.kind),
      s.supabase.from("debt_payments").select("id, amount_pkr").eq("person_id", values.person_id).eq("kind", values.kind),
    ]);
    if (debts.error) return dbFail(debts.error, "load debts");
    if (payments.error) return dbFail(payments.error, "load payments");

    const rate = lockedQarRate(debts.data) ?? (await getRate())?.qarPkr;
    if (!rate) return fail("Exchange rate is unavailable right now. Enter the amount in PKR, or try again shortly.");
    const total = debts.data.reduce((sum, d) => sum + Number(d.amount_pkr), 0);
    const paid = payments.data.reduce((sum, p) => sum + (p.id === id ? 0 : Number(p.amount_pkr)), 0);
    amountPkr = qarPaymentPkr(amount, rate, round2(total - paid));
  } else if (currency === "USD") {
    const rate = await getRate();
    if (!rate) return fail("Exchange rate is unavailable right now. Enter the amount in PKR, or try again shortly.");
    amountPkr = toPkr(amount, currency, rate);
  }

  const row = { ...values, amount_pkr: amountPkr, amount_qar: currency === "QAR" ? round2(amount) : null };
  const { error } = id
    ? await s.supabase.from("debt_payments").update(row).eq("id", id)
    : await s.supabase.from("debt_payments").insert(row);
  return error ? dbFail(error, "save debt payment") : { ok: true };
}

export async function renamePerson(id: string, name: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return fail("Invalid record.");
  const parsed = personName.safeParse(name);
  if (!parsed.success) return validationFail(parsed.error);

  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);

  const { error } = await s.supabase
    .from("debt_people")
    .update({ name: parsed.data.replace(/\s+/g, " ") })
    .eq("id", id);
  if (error?.code === "23505") return fail("Another person already has this name.", { name: ["Another person already has this name."] });
  return error ? dbFail(error, "rename person") : { ok: true };
}

// ---------------------------------------------------------------------------
// Income (salary): converted to QAR on the server with the current rate
// ---------------------------------------------------------------------------

export async function saveIncome(input: IncomeInput): Promise<ActionResult> {
  const parsed = incomeSchema.safeParse(input);
  if (!parsed.success) return validationFail(parsed.error);

  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);

  const rate = await getRate();
  if (!rate) return fail("Exchange rate is unavailable right now. Please try again shortly.");

  const { month, amount, currency } = parsed.data;
  const { error } = await s.supabase.from("incomes").upsert(
    {
      user_id: s.userId,
      month,
      amount,
      currency,
      amount_qar: toQar(amount, currency, rate),
      rate_qar_pkr: rate.qarPkr,
    },
    { onConflict: "user_id,month" },
  );
  return error ? dbFail(error, "save income") : { ok: true };
}

/** Dashboard deposit: saves the month's salary (if given) and a side income (if ticked). */
export async function saveDeposit(input: DepositInput): Promise<ActionResult> {
  const parsed = depositSchema.safeParse(input);
  if (!parsed.success) return validationFail(parsed.error);
  const { month, salary, currency, has_side_income, side_amount_qar, side_reason } = parsed.data;

  if (salary > 0) {
    const saved = await saveIncome({ month, amount: salary, currency });
    if (!saved.ok) return saved;
  }
  if (!has_side_income) return { ok: true };

  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);
  const { error } = await s.supabase
    .from("side_incomes")
    .insert({ month, amount_qar: side_amount_qar, reason: side_reason! });
  return error ? dbFail(error, "save side income") : { ok: true };
}

/** Dashboard withdrawal: QAR moved from the card balance into cash in hand. */
export async function saveWithdrawal(input: WithdrawalInput): Promise<ActionResult> {
  const parsed = withdrawalSchema.safeParse(input);
  if (!parsed.success) return validationFail(parsed.error);

  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);
  const { withdrawal_date, amount_qar, note } = parsed.data;
  const { error } = await s.supabase.from("withdrawals").insert({ withdrawal_date, amount_qar, note: note || null });
  return error ? dbFail(error, "save withdrawal") : { ok: true };
}

// ---------------------------------------------------------------------------
// Profile, PIN and settings
// ---------------------------------------------------------------------------

export async function updateProfile(input: ProfileInput): Promise<ActionResult> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return validationFail(parsed.error);

  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);

  const phone = toE164(parsed.data.country, parsed.data.phone);
  const email = phoneToEmail(phone);

  // A new phone means a new login email. With email confirmation off,
  // Supabase applies the change immediately.
  if (email !== s.email) {
    const { error } = await s.supabase.auth.updateUser({ email, data: { phone } });
    if (error) {
      if (error.code === "email_exists" || error.code === "user_already_exists") {
        return fail("Another account already uses this number.", { phone: ["Another account already uses this number."] });
      }
      console.error("[auth] update email:", error.code, error.message);
      return fail("Couldn't change your phone number. Please try again.");
    }
  }

  const { error } = await s.supabase
    .from("profiles")
    .update({ name: parsed.data.name, phone })
    .eq("id", s.userId);
  return error ? dbFail(error, "update profile") : { ok: true };
}

export async function changePin(input: ChangePinInput): Promise<ActionResult> {
  const parsed = changePinSchema.safeParse(input);
  if (!parsed.success) return validationFail(parsed.error);

  const s = await session();
  if (!s?.email) return fail(SESSION_EXPIRED);

  const keys = [`pin-change:${s.userId}`];
  if (lockRemaining(keys) > 0) return fail("Too many attempts. Try again in a few minutes.");
  await sleep(attemptDelay(keys));

  // Re-authenticate with the current PIN before allowing the change.
  const { error: authError } = await s.supabase.auth.signInWithPassword({
    email: s.email,
    password: parsed.data.currentPin,
  });
  if (authError) {
    recordFailure(keys);
    return fail("Current PIN is incorrect.", { currentPin: ["Current PIN is incorrect."] });
  }
  recordSuccess(keys);

  const { error } = await s.supabase.auth.updateUser({ password: parsed.data.newPin });
  if (error) {
    console.error("[auth] change pin:", error.code, error.message);
    if (error.code === "same_password") return fail("New PIN must be different.", { newPin: ["New PIN must be different."] });
    return fail("Couldn't change your PIN. Please try again.");
  }
  return { ok: true };
}

export async function updateSettings(input: SettingsInput): Promise<ActionResult> {
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return validationFail(parsed.error);

  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);

  const { error } = await s.supabase.from("profiles").update(parsed.data).eq("id", s.userId);
  return error ? dbFail(error, "update settings") : { ok: true };
}

/**
 * "Clear month": everything recorded on a page up to now moves to its History.
 * Only a timestamp is stored; no entries are changed or deleted.
 */
export async function clearSection(section: HistorySection): Promise<ActionResult> {
  if (!isHistorySection(section)) return fail("Unknown page.");

  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);

  const { data: profile, error: loadError } = await s.supabase
    .from("profiles")
    .select("history_cleared_at")
    .eq("id", s.userId)
    .maybeSingle();
  if (loadError) return dbFail(loadError, "load history markers");
  if (!profile) return fail(SESSION_EXPIRED);

  const { error } = await s.supabase
    .from("profiles")
    .update({ history_cleared_at: { ...profile.history_cleared_at, [section]: new Date().toISOString() } })
    .eq("id", s.userId);
  return error ? dbFail(error, "clear section") : { ok: true };
}

/** Drop the cached provider rate so the next /api/rate call fetches a fresh one. */
export async function refreshRate(): Promise<ActionResult> {
  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);
  updateTag(RATE_CACHE_TAG);
  return { ok: true };
}

/** Delete every row the user owns but keep the account and profile. */
export async function deleteAllData(): Promise<ActionResult> {
  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);

  // Children first; RLS limits each delete to the caller's rows.
  const tables = [
    "family_transfers", "debt_payments", "sends", "debts", "debt_people", "charity_entries",
    "installments", "other_entries", "savings", "expenses", "incomes", "side_incomes", "withdrawals",
  ] as const;
  for (const table of tables) {
    const { error } = await s.supabase.from(table).delete().eq("user_id", s.userId);
    if (error) return dbFail(error, `delete all ${table}`);
  }
  return { ok: true };
}

/** Permanently delete the account and all its data, then sign out. */
export async function deleteAccount(): Promise<ActionResult> {
  const s = await session();
  if (!s) return fail(SESSION_EXPIRED);

  const { error } = await s.supabase.rpc("delete_my_account");
  if (error) return dbFail(error, "delete account");

  await s.supabase.auth.signOut();
  redirect("/signup");
}
