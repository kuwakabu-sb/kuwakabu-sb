-- Prevent sellers from approving or rejecting their own listings through direct API updates.
-- Sellers may edit pending listings, resubmit rejected listings, return approved listings
-- to review after edits, or manually mark an approved sale listing as sold.
drop policy if exists "Owners and admins can update listings" on public.listings;

create policy "Owners and admins can update listings"
on public.listings
for update
to authenticated
using (
  (
    (select auth.uid()) = seller_id
    and status in ('pending_review', 'approved', 'rejected')
  )
  or (
    ((select auth.jwt())->'app_metadata'->>'role') = 'admin'
    and status = 'pending_review'
  )
)
with check (
  (
    (select auth.uid()) = seller_id
    and status in ('pending_review', 'sold')
  )
  or (
    ((select auth.jwt())->'app_metadata'->>'role') = 'admin'
    and status in ('approved', 'rejected')
  )
);
