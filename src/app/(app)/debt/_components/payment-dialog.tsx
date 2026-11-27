"use client";

import { toast } from "sonner";
import { EntityFormDialog } from "@/components/form/entity-form-dialog";
import { PoolWarning } from "@/components/app/pool-warning";
import { useAction, useMoney, useRate } from "@/lib/queries";
import { saveDebtPayment } from "../../actions";
import { debtPaymentSchema, type DebtPaymentInput } from "@/lib/validation/schemas";
import { lockedQarRate, qarPaymentPkr, validatePayment, type DebtKind } from "@/lib/calc/debts";
import { parseAmount, round2, toPkr, type Currency } from "@/lib/currency";
import { todayISO } from "@/lib/dates";
import type { Tables } from "@/lib/database.types";
import { DEBT_TEXT } from "./debt-text";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: { id: string; name: string };
  kind: DebtKind;
  /** What the person still owes / is owed, across all their debts. */
  remaining: number;
  /** Debt pool left (only used for "taken"). */
  poolRemaining: number;
  /** This person's debts of this kind: QAR ones set the rate for QAR payments. */
  debts: Pick<Tables<"debts">, "amount_pkr" | "amount_qar">[];
  /** Payment being edited, if any. */
  editing?: Tables<"debt_payments"> | null;
};

/** Pay a person back (taken) or record money received (given), capped at what's remaining. */
export function PaymentDialog({ open, onOpenChange, person, kind, remaining, poolRemaining, debts, editing }: Props) {
  const money = useMoney();
  const { data: rate } = useRate();
  const save = useAction(saveDebtPayment);
  const text = DEBT_TEXT[kind];
  // When editing, the old amount is freed up again.
  const available = round2(remaining + Number(editing?.amount_pkr ?? 0));
  const qarRate = lockedQarRate(debts) ?? rate?.qarPkr ?? null;

  /** PKR value of what was typed; null while the rate needed isn't loaded (the server still checks). */
  const inPkr = (values: DebtPaymentInput): number | null => {
    const amount = parseAmount(values.amount);
    const currency = (values.currency ?? "PKR") as Currency;
    if (!Number.isFinite(amount) || amount <= 0 || currency === "PKR") return amount;
    if (currency === "QAR") return qarRate ? qarPaymentPkr(amount, qarRate, available) : null;
    return rate ? toPkr(amount, currency, rate) : null;
  };

  return (
    <EntityFormDialog<DebtPaymentInput>
      open={open}
      onOpenChange={onOpenChange}
      title={`${editing ? "Edit" : text.payTitle} · ${person.name}`}
      description={`${money.pkr(available)} ${kind === "taken" ? "left to pay" : "left to receive"}`}
      schema={debtPaymentSchema}
      submitLabel={editing ? "Save changes" : `Save ${text.paid.toLowerCase()}`}
      fields={[
        { name: "paid_on", label: "Date", type: "date" },
        { name: "amount", label: "Amount", type: "money", currency: "PKR", currencyField: "currency" },
      ]}
      defaultValues={{
        person_id: person.id,
        kind,
        paid_on: editing?.paid_on ?? todayISO(),
        amount: editing ? String(Number(editing.amount_qar ?? editing.amount_pkr)) : "",
        currency: editing?.amount_qar != null ? "QAR" : "PKR",
      }}
      renderExtra={(values) => {
        if (!values.amount) return null;
        const amount = inPkr(values);
        if (amount == null) return null;
        const problem = validatePayment(available, amount);
        if (problem) return <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{problem}</p>;
        const currency = values.currency ?? "PKR";
        return (
          <div className="grid gap-3">
            {kind === "taken" && (
              <PoolWarning label="debt" remaining={poolRemaining} amount={amount} previousAmount={Number(editing?.amount_pkr ?? 0)} />
            )}
            <p className="text-sm text-muted-foreground num">
              {currency !== "PKR" && (
                <>
                  ≈ <span className="font-medium text-foreground">{money.pkr(amount)}</span> ·{" "}
                </>
              )}
              Remaining after this: <span className="font-semibold text-foreground">{money.pkr(available - amount)}</span>
              {available - amount === 0 && " · fully cleared"}
            </p>
            {kind === "given" && currency === "QAR" && (
              <p className="text-xs text-muted-foreground">Added back to your dashboard balance.</p>
            )}
          </div>
        );
      }}
      onSubmit={async (values) => {
        const amount = inPkr(values);
        const problem = amount == null ? null : validatePayment(available, amount);
        if (problem) {
          toast.error(problem);
          return false;
        }
        return save.mutateAsync([values, editing?.id]).then(() => {
          toast.success(editing ? "Payment updated" : `${text.paid} recorded`);
          return true;
        }, () => false);
      }}
    />
  );
}
