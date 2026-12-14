-- Remove the remaining overlapping SELECT policy on beetle size records.
-- The consolidated policy already grants published rows to the public and
-- owner/admin visibility to authenticated users.
drop policy if exists "Owners and admins can view beetle size records"
  on public.beetle_size_records;
