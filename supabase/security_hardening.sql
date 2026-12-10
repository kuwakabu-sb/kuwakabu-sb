-- KUWAKABU SB security and RLS performance hardening
-- Safe to run after schema.sql and marketplace.sql.

-- Keep Data API table grants narrow. RLS remains the row-level boundary.
revoke all on table public.listings from anon, authenticated;
grant select on table public.listings to anon, authenticated;
grant insert, update, delete on table public.listings to authenticated;

revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to anon, authenticated;
grant update (nickname) on table public.profiles to authenticated;

revoke all on table public.listing_inquiries from anon, authenticated;
grant select, insert on table public.listing_inquiries to authenticated;
grant update (read_at, seller_reply, replied_at) on public.listing_inquiries to authenticated;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
create index if not exists listing_inquiries_listing_idx on public.listing_inquiries(listing_id);

drop policy if exists "Anyone can view approved listings" on public.listings;
create policy "Anyone can view approved listings" on public.listings
for select using (status = 'approved' or (select auth.uid()) = seller_id or ((select auth.jwt())->'app_metadata'->>'role') = 'admin');

drop policy if exists "Authenticated users can submit listings" on public.listings;
create policy "Authenticated users can submit listings" on public.listings
for insert to authenticated with check ((select auth.uid()) = seller_id and status = 'pending_review');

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

drop policy if exists "Buyers can send inquiries for active listings" on public.listing_inquiries;
create policy "Buyers can send inquiries for active listings" on public.listing_inquiries
for insert to authenticated with check (
  (select auth.uid()) = buyer_id and buyer_id <> seller_id and exists (
    select 1 from public.listings l where l.id = listing_id and l.seller_id = listing_inquiries.seller_id and l.status = 'approved'
  )
);
drop policy if exists "Participants can read their inquiries" on public.listing_inquiries;
create policy "Participants can read their inquiries" on public.listing_inquiries
for select to authenticated using ((select auth.uid()) = buyer_id or (select auth.uid()) = seller_id);
drop policy if exists "Sellers can update inquiry replies" on public.listing_inquiries;
create policy "Sellers can update inquiry replies" on public.listing_inquiries
for update to authenticated using ((select auth.uid()) = seller_id) with check ((select auth.uid()) = seller_id);
