-- Consolidate listing UPDATE permissions into one policy.
drop policy if exists "Sellers can edit pending listings" on public.listings;
drop policy if exists "Sellers can mark own approved listings sold" on public.listings;
drop policy if exists "Admins can review listings" on public.listings;
drop policy if exists "Owners and admins can update listings" on public.listings;
create policy "Owners and admins can update listings" on public.listings
for update to authenticated
using (
  ((select auth.uid()) = seller_id and status in ('pending_review','approved'))
  or (((select auth.jwt())->'app_metadata'->>'role') = 'admin' and status = 'pending_review')
)
with check (
  ((select auth.uid()) = seller_id and status in ('pending_review','sold'))
  or (((select auth.jwt())->'app_metadata'->>'role') = 'admin' and status in ('approved','rejected'))
);