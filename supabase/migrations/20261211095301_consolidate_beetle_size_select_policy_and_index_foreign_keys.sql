-- Remove duplicate permissive SELECT policies and cover FK indexes.
drop policy if exists "Owners and owner-admin can view beetle size records" on public.beetle_size_records;
drop policy if exists "Published beetle size records are public" on public.beetle_size_records;
create policy "Owners admins and public can view beetle size records" on public.beetle_size_records
for select to anon,authenticated using(status='published' or user_id=(select auth.uid()) or ((select auth.jwt())->'app_metadata'->>'role')='admin');
create index if not exists beetle_size_admin_inbox_record_id_idx on public.beetle_size_admin_inbox(record_id);
create index if not exists beetle_size_admin_inbox_report_id_idx on public.beetle_size_admin_inbox(report_id);
create index if not exists beetle_size_records_reviewed_by_idx on public.beetle_size_records(reviewed_by);
create index if not exists beetle_size_reports_reporter_id_idx on public.beetle_size_reports(reporter_id);