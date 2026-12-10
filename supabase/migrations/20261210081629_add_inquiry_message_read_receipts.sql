create table if not exists public.listing_inquiry_message_reads (
  message_id uuid not null references public.listing_inquiry_messages(id) on delete cascade,
  reader_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (message_id, reader_id)
);

alter table public.listing_inquiry_message_reads enable row level security;

revoke all on public.listing_inquiry_message_reads from anon, authenticated;
grant select, insert on public.listing_inquiry_message_reads to authenticated;

drop policy if exists "Inquiry participants can view message read receipts" on public.listing_inquiry_message_reads;
create policy "Inquiry participants can view message read receipts"
on public.listing_inquiry_message_reads
for select
to authenticated
using (
  exists (
    select 1
    from public.listing_inquiry_messages m
    join public.listing_inquiries i on i.id = m.inquiry_id
    where m.id = listing_inquiry_message_reads.message_id
      and (i.buyer_id = (select auth.uid()) or i.seller_id = (select auth.uid()))
  )
);

drop policy if exists "Recipients can mark incoming messages read" on public.listing_inquiry_message_reads;
create policy "Recipients can mark incoming messages read"
on public.listing_inquiry_message_reads
for insert
to authenticated
with check (
  reader_id = (select auth.uid())
  and exists (
    select 1
    from public.listing_inquiry_messages m
    join public.listing_inquiries i on i.id = m.inquiry_id
    where m.id = listing_inquiry_message_reads.message_id
      and m.sender_id <> (select auth.uid())
      and (i.buyer_id = (select auth.uid()) or i.seller_id = (select auth.uid()))
  )
);

alter publication supabase_realtime add table public.listing_inquiry_message_reads;