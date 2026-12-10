
drop policy if exists "Exchange participants can view exchanged items" on public.listings;
create policy "Exchange participants can view exchanged items"
on public.listings for select to authenticated
using (
  exists (
    select 1 from public.exchange_requests er
    where (er.owner_id = (select auth.uid()) or er.requester_id = (select auth.uid()))
      and er.status in ('negotiating','failed','completed')
      and (er.listing_id = listings.id or er.offered_listing_id = listings.id)
  )
);
