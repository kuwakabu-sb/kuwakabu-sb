
drop policy if exists "Exchange participants can view exchanged items" on public.listings;
drop policy if exists "Anyone can view approved listings" on public.listings;
create policy "Anyone can view approved listings"
on public.listings for select
using (
  status = 'approved'
  or (select auth.uid()) = seller_id
  or (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  or exists (
    select 1 from public.exchange_requests er
    where (er.owner_id = (select auth.uid()) or er.requester_id = (select auth.uid()))
      and er.status in ('negotiating','failed','completed')
      and (er.listing_id = listings.id or er.offered_listing_id = listings.id)
  )
);
