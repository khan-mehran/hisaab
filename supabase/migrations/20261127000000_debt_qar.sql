-- =============================================================================
-- Debts in QAR: money lent from the Qatar balance.
--
-- * debts.amount_qar / debt_payments.amount_qar hold the QAR amount when the
--   entry was typed in QAR (amount_pkr is still filled, so the PKR ledger,
--   the balance guard and the debt pool keep working unchanged).
-- * monthly_totals gains lent_qar (given debts in QAR, by debt date) and
--   lent_back_qar (QAR received back, by payment date). The dashboard balance
--   subtracts the first and adds the second.
--
-- Run in Supabase Dashboard > SQL Editor, after 20261126000000_side_incomes.
-- =============================================================================

-- "if not exists" makes this safe to run again.
alter table public.debts
  add column if not exists amount_qar numeric(14,2) check (amount_qar > 0);

alter table public.debt_payments
  add column if not exists amount_qar numeric(14,2) check (amount_qar > 0);

-- New columns must go last.
create or replace view public.monthly_totals
with (security_invoker = true) as
select
  user_id,
  month,
  sum(expenses_qar)          as expenses_qar,
  sum(sent_qar)              as sent_qar,
  sum(personal_savings_qar)  as personal_savings_qar,
  sum(family_savings_qar)    as family_savings_qar,
  sum(side_income_qar)       as side_income_qar,
  sum(lent_qar)              as lent_qar,
  sum(lent_back_qar)         as lent_back_qar
from (
  select user_id, date_trunc('month', date_from)::date as month,
         amount_qar as expenses_qar, 0 as sent_qar,
         0 as personal_savings_qar, 0 as family_savings_qar, 0 as side_income_qar,
         0 as lent_qar, 0 as lent_back_qar
    from public.expenses
  union all
  select user_id, date_trunc('month', sent_date)::date,
         0, amount_qar, 0, 0, 0, 0, 0
    from public.sends
  union all
  select user_id, date_trunc('month', saved_date)::date,
         0, 0,
         case when kind = 'personal' then amount_qar else 0 end,
         case when kind = 'family'   then amount_qar else 0 end,
         0, 0, 0
    from public.savings
  union all
  select user_id, month, 0, 0, 0, 0, amount_qar, 0, 0
    from public.side_incomes
  union all
  select user_id, date_trunc('month', debt_date)::date, 0, 0, 0, 0, 0, amount_qar, 0
    from public.debts
   where kind = 'given' and amount_qar is not null
  union all
  select user_id, date_trunc('month', paid_on)::date, 0, 0, 0, 0, 0, 0, amount_qar
    from public.debt_payments
   where kind = 'given' and amount_qar is not null
) t
group by user_id, month;
