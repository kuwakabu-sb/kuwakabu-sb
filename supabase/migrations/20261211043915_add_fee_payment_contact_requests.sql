create table if not exists public.platform_fee_payment_requests (
  id uuid primary key default gen_random_uuid(),
  fee_id uuid not null unique references public.platform_fee_ledger(id) on delete cascade,
  payer_id uuid not null references auth.users(id) on delete cascade,
  message text not null default '手数料の支払い方法を案内してください。',
  admin_reply text,
  status text not null default 'open' check (status in ('open','replied','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  replied_at timestamptz
);

alter table public.platform_fee_payment_requests enable row level security;

drop policy if exists "Payers and admins read fee payment requests" on public.platform_fee_payment_requests;
create policy "Payers and admins read fee payment requests"
on public.platform_fee_payment_requests for select to authenticated
using (payer_id = (select auth.uid()) or ((select auth.jwt())->'app_metadata'->>'role') = 'admin');

drop policy if exists "Payers create own fee payment requests" on public.platform_fee_payment_requests;
create policy "Payers create own fee payment requests"
on public.platform_fee_payment_requests for insert to authenticated
with check (
  payer_id = (select auth.uid())
  and exists (
    select 1 from public.platform_fee_ledger f
    where f.id = platform_fee_payment_requests.fee_id
      and f.payer_id = (select auth.uid())
      and f.status = 'due'
  )
  and status = 'open'
  and admin_reply is null
);

revoke all on public.platform_fee_payment_requests from public, anon;
grant select, insert on public.platform_fee_payment_requests to authenticated;
