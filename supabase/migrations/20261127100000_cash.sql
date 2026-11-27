-- =============================================================================
-- Cash: withdrawals move QAR from the card balance into cash in hand, and each
-- expense says whether it was paid by card or cash.
--
-- * withdrawals: QAR taken out of the card.
-- * expenses.paid_from: 'card' (default, existing rows) or 'cash'.
-- * monthly_totals gains cash_expenses_qar and withdrawn_qar. The dashboard
--   balance (card) subtracts withdrawals and card expenses only; cash in hand
--   is withdrawals minus cash expenses.
--
-- Run in Supabase Dashboard > SQL Editor, after 20261127000000_debt_qar.
-- =============================================================================

alter table public.expenses
  add column if not exists paid_from text not null default 'card' check (paid_from in ('card', 'cash'));

create table if not exists public.withdrawals (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users on delete cascade,
  withdrawal_date date not null,
  amount_qar      numeric(14,2) not null check (amount_qar > 0),
  note            text check (length(note) <= 200),
  created_at      timestamptz not null default now()
);

create index if not exists withdrawals_user_date_idx on public.withdrawals (user_id, withdrawal_date);

alter table public.withdrawals enable row level security;

drop policy if exists "withdrawals: owner select" on public.withdrawals;
drop policy if exists "withdrawals: owner insert" on public.withdrawals;
drop policy if exists "withdrawals: owner update" on public.withdrawals;
drop policy if exists "withdrawals: owner delete" on public.withdrawals;
create policy "withdrawals: owner select" on public.withdrawals
  for select to authenticated using (user_id = (select auth.uid()));
create policy "withdrawals: owner insert" on public.withdrawals
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "withdrawals: owner update" on public.withdrawals
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "withdrawals: owner delete" on public.withdrawals
  for delete to authenticated using (user_id = (select auth.uid()));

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
  sum(lent_back_qar)         as lent_back_qar,
  sum(cash_expenses_qar)     as cash_expenses_qar,
  sum(withdrawn_qar)         as withdrawn_qar
from (
  select user_id, date_trunc('month', date_from)::date as month,
         amount_qar as expenses_qar, 0 as sent_qar,
         0 as personal_savings_qar, 0 as family_savings_qar, 0 as side_income_qar,
         0 as lent_qar, 0 as lent_back_qar,
         case when paid_from = 'cash' then amount_qar else 0 end as cash_expenses_qar,
         0 as withdrawn_qar
    from public.expenses
  union all
  select user_id, date_trunc('month', sent_date)::date,
         0, amount_qar, 0, 0, 0, 0, 0, 0, 0
    from public.sends
  union all
  select user_id, date_trunc('month', saved_date)::date,
         0, 0,
         case when kind = 'personal' then amount_qar else 0 end,
         case when kind = 'family'   then amount_qar else 0 end,
         0, 0, 0, 0, 0
    from public.savings
  union all
  select user_id, month, 0, 0, 0, 0, amount_qar, 0, 0, 0, 0
    from public.side_incomes
  union all
  select user_id, date_trunc('month', debt_date)::date, 0, 0, 0, 0, 0, amount_qar, 0, 0, 0
    from public.debts
   where kind = 'given' and amount_qar is not null
  union all
  select user_id, date_trunc('month', paid_on)::date, 0, 0, 0, 0, 0, 0, amount_qar, 0, 0
    from public.debt_payments
   where kind = 'given' and amount_qar is not null
  union all
  select user_id, date_trunc('month', withdrawal_date)::date, 0, 0, 0, 0, 0, 0, 0, 0, amount_qar
    from public.withdrawals
) t
group by user_id, month;
