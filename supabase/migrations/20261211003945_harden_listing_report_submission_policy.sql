drop policy if exists "Users submit reports" on public.listing_reports;
create policy "Users submit reports"
on public.listing_reports
for insert
to authenticated
with check (
  reporter_id = (select auth.uid())
  and status = 'open'
  and exists (
    select 1
    from public.listings l
    where l.id = listing_reports.listing_id
      and l.status = 'approved'
      and l.seller_id <> (select auth.uid())
  )
);
