"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/form/field";
import { MoneyInput } from "@/components/form/money-input";
import { useAction } from "@/lib/queries";
import { withdrawalSchema, type WithdrawalInput } from "@/lib/validation/schemas";
import { currentMonth, todayISO } from "@/lib/dates";
import { saveWithdrawal } from "./actions";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Selected dashboard month (YYYY-MM). */
  month: string;
};

/** Take cash out of the card: lowers the balance and adds to cash in hand. */
export function WithdrawDialog({ open, onOpenChange, month }: Props) {
  const save = useAction(saveWithdrawal, "Withdrawal saved");

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<WithdrawalInput>({
    resolver: zodResolver(withdrawalSchema, undefined, { raw: true }),
  });

  useEffect(() => {
    if (!open) return;
    reset({ withdrawal_date: month === currentMonth() ? todayISO() : `${month}-01`, amount_qar: "", note: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when opening
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Withdraw cash</DialogTitle>
          <DialogDescription>Cash taken out of your card. It leaves the balance and is added to cash in hand.</DialogDescription>
        </DialogHeader>

        <form
          noValidate
          className="grid gap-4"
          onSubmit={handleSubmit(async (values) => {
            if (await save.mutateAsync([values]).then(() => true, () => false)) onOpenChange(false);
          })}
        >
          <Field label="Date" htmlFor="withdrawal_date" error={errors.withdrawal_date?.message}>
            <Input id="withdrawal_date" type="date" className="h-10" {...register("withdrawal_date")} />
          </Field>
          <Field label="Amount" htmlFor="withdraw_amount" error={errors.amount_qar?.message}>
            <MoneyInput id="withdraw_amount" currency="QAR" invalid={!!errors.amount_qar} {...register("amount_qar")} />
          </Field>
          <Field label="Note" htmlFor="withdraw_note" error={errors.note?.message}>
            <Input id="withdraw_note" maxLength={200} placeholder="Optional, e.g. ATM at City Center" className="h-10" {...register("note")} />
          </Field>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2Icon className="animate-spin" />}
              Save withdrawal
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
