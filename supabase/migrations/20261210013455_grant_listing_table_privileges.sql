-- Grant the minimum table privileges; RLS policies continue to enforce row-level access.
grant select on public.listings to anon, authenticated;
grant insert, update, delete on public.listings to authenticated;