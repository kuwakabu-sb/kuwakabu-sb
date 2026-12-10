-- KUWAKABU SB: secure moderation and seller cancellation policies
-- Run this migration in Supabase SQL Editor after reviewing the current policies.
-- Admin role must be assigned by a trusted server-side process / Supabase Dashboard
-- in auth.users.app_metadata (for example: {"role":"admin"}). Never use user_metadata.

drop policy if exists "Admins can view all listings" on public.listings;
create policy "Admins can view all listings" on public.listings
  for select to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can moderate listings" on public.listings;
create policy "Admins can moderate listings" on public.listings
  for update to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Sellers can delete pending listings" on public.listings;
create policy "Sellers can delete pending listings" on public.listings
  for delete to authenticated
  using (auth.uid() = seller_id and status = 'pending_review');
