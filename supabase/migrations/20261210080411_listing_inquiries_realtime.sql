-- Enable realtime updates for private buyer/seller listing inquiries.
do $migration$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'listing_inquiries'
  ) then
    alter publication supabase_realtime add table public.listing_inquiries;
  end if;
end;
$migration$;
