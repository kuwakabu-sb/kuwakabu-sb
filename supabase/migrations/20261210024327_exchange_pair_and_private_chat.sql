alter table public.exchange_requests
  add column if not exists offered_listing_id uuid references public.listings(id) on delete set null;

create table if not exists public.exchange_messages (
  id uuid primary key default gen_random_uuid(),
  exchange_request_id uuid not null references public.exchange_requests(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (char_length(message) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists exchange_messages_request_created_idx
  on public.exchange_messages(exchange_request_id, created_at asc);

alter table public.exchange_messages enable row level security;
revoke all on public.exchange_messages from anon, authenticated;
grant select, insert on public.exchange_messages to authenticated;

drop policy if exists "Exchange participants can read chat" on public.exchange_messages;
create policy "Exchange participants can read chat"
on public.exchange_messages for select to authenticated
using (exists (
  select 1 from public.exchange_requests er
  where er.id = exchange_request_id
    and (er.owner_id = (select auth.uid()) or er.requester_id = (select auth.uid()))
));
drop policy if exists "Exchange participants can send chat" on public.exchange_messages;
create policy "Exchange participants can send chat"
on public.exchange_messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and exists (
    select 1 from public.exchange_requests er
    where er.id = exchange_request_id
      and (er.owner_id = (select auth.uid()) or er.requester_id = (select auth.uid()))
      and er.status in ('pending','accepted')
  )
);

drop policy if exists "Users can request exchanges" on public.exchange_requests;
create policy "Users can request exchanges"
on public.exchange_requests for insert to authenticated
with check (
  requester_id = (select auth.uid()) and owner_id <> (select auth.uid()) and status = 'pending'
  and exists (
    select 1 from public.listings target
    where target.id = listing_id and target.seller_id = owner_id
      and target.status = 'approved' and target.listing_type in ('trade','both')
  )
  and (
    offered_listing_id is null or exists (
      select 1 from public.listings offered
      where offered.id = offered_listing_id and offered.seller_id = (select auth.uid())
        and offered.status = 'approved'
    )
  )
);