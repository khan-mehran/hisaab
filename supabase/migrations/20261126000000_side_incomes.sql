-- =============================================================================
-- Side income: money received on top of the salary (freelance, gifts, ...).
-- Stored in QAR against a month and added to the dashboard balance.
-- Run once in Supabase Dashboard > SQL Editor.
-- =============================================================================

create table public.side_incomes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  month      date not null check (extract(day from month) = 1),
  amount_qar numeric(14,2) not null check (amount_qar > 0),
  reason     text not null check (length(trim(reason)) between 1 and 200),
  created_at timestamptz not null default now()
);

create index side_incomes_user_month_idx on public.side_incomes (user_id, month);

alter table public.side_incomes enable row level security;

create policy "side_incomes: owner select" on public.side_incomes
  for select to authenticated using (user_id = (select auth.uid()));
create policy "side_incomes: owner insert" on public.side_incomes
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "side_incomes: owner update" on public.side_incomes
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "side_incomes: owner delete" on public.side_incomes
  for delete to authenticated using (user_id = (select auth.uid()));

-- monthly_totals gains side_income_qar (new columns must go last).
create or replace view public.monthly_totals
with (security_invoker = true) as
select
  user_id,
  month,
  sum(expenses_qar)          as expenses_qar,
  sum(sent_qar)              as sent_qar,
  sum(personal_savings_qar)  as personal_savings_qar,
  sum(family_savings_qar)    as family_savings_qar,
  sum(side_income_qar)       as side_income_qar
from (
  select user_id, date_trunc('month', date_from)::date as month,
         amount_qar as expenses_qar, 0 as sent_qar,
         0 as personal_savings_qar, 0 as family_savings_qar, 0 as side_income_qar
    from public.expenses
  union all
  select user_id, date_trunc('month', sent_date)::date,
         0, amount_qar, 0, 0, 0
    from public.sends
  union all
  select user_id, date_trunc('month', saved_date)::date,
         0, 0,
         case when kind = 'personal' then amount_qar else 0 end,
         case when kind = 'family'   then amount_qar else 0 end,
         0
    from public.savings
  union all
  select user_id, month, 0, 0, 0, 0, amount_qar
    from public.side_incomes
) t
group by user_id, month;
