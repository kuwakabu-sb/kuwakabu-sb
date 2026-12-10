drop policy if exists "Sellers can delete pending listings" on public.listings;
create policy "Sellers can delete pending listings" on public.listings
for delete to authenticated
using ((select auth.uid()) = seller_id and status = 'pending_review');