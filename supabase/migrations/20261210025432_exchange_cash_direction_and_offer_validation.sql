
alter table public.exchange_requests
  add column if not exists cash_from_owner integer not null default 0;
alter table public.exchange_requests
  drop constraint if exists exchange_requests_cash_direction_check;
alter table public.exchange_requests
  add constraint exchange_requests_cash_direction_check
  check (
    cash_from_requester between 0 and 99999999
    and cash_from_owner between 0 and 99999999
    and not (cash_from_requester > 0 and cash_from_owner > 0)
  );

drop policy if exists "Users can request exchanges" on public.exchange_requests;
create policy "Users can request exchanges" on public.exchange_requests
for insert to authenticated
with check (
  requester_id = (select auth.uid())
  and owner_id <> (select auth.uid())
  and status = 'pending'
  and exists (
    select 1 from public.listings target
    where target.id = exchange_requests.listing_id
      and target.seller_id = exchange_requests.owner_id
      and target.status = 'approved'
      and target.listing_type in ('trade','both')
      and (target.allow_cash_difference or (exchange_requests.cash_from_requester = 0 and exchange_requests.cash_from_owner = 0))
  )
  and (
    offered_listing_id is null
    or exists (
      select 1 from public.listings offered
      where offered.id = exchange_requests.offered_listing_id
        and offered.seller_id = (select auth.uid())
        and offered.status = 'approved'
        and offered.listing_type in ('trade','both')
    )
  )
);
