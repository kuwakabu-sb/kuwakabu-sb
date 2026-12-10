-- Applied to the connected Supabase project as exchange_waiting_room_and_negotiation.
-- Keep this file in sync with the live migration.
alter table public.exchange_requests
  drop constraint if exists exchange_requests_status_check;
alter table public.exchange_requests
  add constraint exchange_requests_status_check
  check (status in ('pending','negotiating','failed','not_selected','cancelled','completed'));

drop index if exists public.exchange_requests_one_pending_per_user;
create unique index exchange_requests_one_open_request_per_user
  on public.exchange_requests(listing_id, requester_id)
  where status in ('pending','negotiating');
create unique index if not exists exchange_requests_one_negotiation_per_listing
  on public.exchange_requests(listing_id)
  where status = 'negotiating';

alter table public.exchange_requests
  add column if not exists selected_at timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists failed_at timestamptz;

drop policy if exists "Owners can respond to exchange requests" on public.exchange_requests;
drop policy if exists "Requesters can cancel exchange requests" on public.exchange_requests;
revoke update on public.exchange_requests from anon, authenticated;

drop policy if exists "Exchange participants can read chat" on public.exchange_messages;
drop policy if exists "Exchange participants can send chat" on public.exchange_messages;
create policy "Selected exchange participants can read chat"
on public.exchange_messages for select to authenticated
using (exists (
  select 1 from public.exchange_requests er
  where er.id = exchange_messages.exchange_request_id
    and (er.owner_id = (select auth.uid()) or er.requester_id = (select auth.uid()))
    and er.status in ('negotiating','failed','completed')
));
create policy "Only negotiating participants can send chat"
on public.exchange_messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and exists (
    select 1 from public.exchange_requests er
    where er.id = exchange_messages.exchange_request_id
      and (er.owner_id = (select auth.uid()) or er.requester_id = (select auth.uid()))
      and er.status = 'negotiating'
  )
);

-- The live database also contains the four RPCs below:
-- select_exchange_candidate(uuid), fail_exchange_negotiation(uuid),
-- complete_exchange(uuid), cancel_exchange_request(uuid),
-- and the aggregate-only get_exchange_interest_counts(uuid[]) function.
