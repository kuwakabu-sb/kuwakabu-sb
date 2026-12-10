create table if not exists public.listing_inquiry_messages (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.listing_inquiries(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists listing_inquiry_messages_thread_idx
  on public.listing_inquiry_messages(inquiry_id, created_at);
alter table public.listing_inquiry_messages enable row level security;
drop policy if exists "Inquiry participants can read conversation messages" on public.listing_inquiry_messages;
create policy "Inquiry participants can read conversation messages"
  on public.listing_inquiry_messages for select to authenticated
  using (exists (select 1 from public.listing_inquiries i
    where i.id = inquiry_id and (i.buyer_id = (select auth.uid()) or i.seller_id = (select auth.uid()))));
drop policy if exists "Inquiry participants can send conversation messages" on public.listing_inquiry_messages;
create policy "Inquiry participants can send conversation messages"
  on public.listing_inquiry_messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and exists (select 1 from public.listing_inquiries i
    where i.id = inquiry_id and (i.buyer_id = (select auth.uid()) or i.seller_id = (select auth.uid()))));
revoke all on public.listing_inquiry_messages from anon, authenticated;
grant select, insert on public.listing_inquiry_messages to authenticated;
do $do$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='listing_inquiry_messages') then
    alter publication supabase_realtime add table public.listing_inquiry_messages;
  end if;
end $do$;
