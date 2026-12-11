drop policy if exists "Admins review beetle size records" on public.beetle_size_records;
drop policy if exists "Only owner-admin reviews beetle size records" on public.beetle_size_records;
create policy "Only owner-admin reviews beetle size records" on public.beetle_size_records
for update to authenticated
using ((select auth.uid()) = 'b493159a-2749-4fba-a062-b2bdde68a47c'::uuid)
with check ((select auth.uid()) = 'b493159a-2749-4fba-a062-b2bdde68a47c'::uuid);