-- KUWAKABU SB moderation policies
-- Admin role must be assigned by a trusted server-side process / Supabase Dashboard
-- in auth.users.app_metadata (for example: {"role":"admin"}). Never use user_metadata.

drop policy if exists "Sellers can edit pending listings" on public.listings;
drop policy if exists "Sellers can mark own approved listings sold" on public.listings;
drop policy if exists "Admins can review listings" on public.listings;
drop policy if exists "Admins can moderate listings" on public.listings;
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

drop policy if exists "Sellers can delete pending listings" on public.listings;
create policy "Sellers can delete pending listings" on public.listings
  for delete to authenticated
  using ((select auth.uid()) = seller_id and status = 'pending_review');
