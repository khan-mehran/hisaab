"use client";

import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/form/field";
import { MoneyInput } from "@/components/form/money-input";
import { SelectField } from "@/components/form/select-field";
import { useAction, useIncomes, useMoney, useProfile } from "@/lib/queries";
import { depositSchema, type DepositInput } from "@/lib/validation/schemas";
import { CURRENCIES, type Currency } from "@/lib/currency";
import { salaryForMonth } from "@/lib/calc/balance";
import { monthLabel } from "@/lib/dates";
import { saveDeposit } from "./actions";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Selected dashboard month (YYYY-MM). */
  month: string;
};

/** Add the month's salary and, optionally, a side income on top of it. */
export function DepositDialog({ open, onOpenChange, month }: Props) {
  const { data: profile } = useProfile();
  const incomes = useIncomes();
  const money = useMoney();
  const save = useAction(saveDeposit, "Deposit saved");

  const { register, handleSubmit, reset, setValue, control, formState: { errors, isSubmitting } } = useForm<DepositInput>({
    resolver: zodResolver(depositSchema, undefined, { raw: true }),
  });
  const [currency, hasSideIncome] = useWatch({ control, name: ["currency", "has_side_income"] });

  // Prefill the salary saved for exactly this month; a carried-over one stays untouched.
  const saved = incomes.data?.find((i) => i.month.slice(0, 7) === month);
  const carried = saved ? null : salaryForMonth(incomes.data ?? [], month);
  useEffect(() => {
    if (!open) return;
    reset({
      month,
      salary: saved ? String(Number(saved.amount)) : "",
      currency: saved?.currency ?? profile?.salary_currency ?? "QAR",
      has_side_income: false,
      side_amount_qar: "",
      side_reason: "",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when opening
  }, [open]);

  const cur = (currency ?? "QAR") as Currency;

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add deposit</DialogTitle>
          <DialogDescription>Money coming in for {monthLabel(month)}. It is added to your balance.</DialogDescription>
        </DialogHeader>

        <form
          noValidate
          className="grid gap-4"
          onSubmit={handleSubmit(async (values) => {
            // An unchanged salary isn't re-saved, so its rate isn't refreshed.
            const unchanged = saved && saved.currency === values.currency && Number(values.salary) === Number(saved.amount);
            if (unchanged) values = { ...values, salary: "" };
            if (await save.mutateAsync([values]).then(() => true, () => false)) onOpenChange(false);
          })}
        >
          <Field
            label="Salary"
            htmlFor="deposit_salary"
            error={errors.salary?.message}
            hint={
              carried
                ? `Salary received this month; it adds to what's left. Last salary: ${money.format(Number(carried.amount), carried.currency)}.`
                : "Salary received this month; it adds to what's left."
            }
          >
            <div className="flex gap-2">
              <div className="flex-1">
                <MoneyInput id="deposit_salary" currency={cur} invalid={!!errors.salary} {...register("salary")} />
              </div>
              <SelectField
                value={cur}
                onChange={(v) => setValue("currency", v as Currency)}
                options={CURRENCIES.map((c) => ({ value: c, label: c }))}
                className="w-24"
              />
            </div>
          </Field>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm font-medium">
            <input type="checkbox" className="size-4 accent-primary" {...register("has_side_income")} />
            Side income
            <span className="ml-auto text-xs font-normal text-muted-foreground">Extra money on top of salary</span>
          </label>

          {hasSideIncome && (
            <>
              <Field label="Side income amount" htmlFor="side_amount_qar" error={errors.side_amount_qar?.message}>
                <MoneyInput id="side_amount_qar" currency="QAR" invalid={!!errors.side_amount_qar} {...register("side_amount_qar")} />
              </Field>
              <Field label="Where did it come from?" htmlFor="side_reason" error={errors.side_reason?.message}>
                <Input
                  id="side_reason"
                  maxLength={200}
                  placeholder="e.g. Freelance project, bonus, gift"
                  aria-invalid={!!errors.side_reason || undefined}
                  className="h-10"
                  {...register("side_reason")}
                />
              </Field>
            </>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2Icon className="animate-spin" />}
              Save deposit
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
