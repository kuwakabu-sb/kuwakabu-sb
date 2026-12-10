-- Follow-up migration for the exchange waiting room.
-- The initial exchange tables are created by supabase/exchange.sql.
alter table public.exchange_requests
  add column if not exists offered_listing_id uuid;

create table if not exists public.exchange_messages (
  id uuid primary key default gen_random_uuid(),
  exchange_request_id uuid not null references public.exchange_requests(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (char_length(message) between 1 and 2000),
  created_at timestamptz not null default now()
);
alter table public.exchange_messages enable row level security;
revoke all on public.exchange_messages from anon, authenticated;
grant select, insert on public.exchange_messages to authenticated;
create index if not exists exchange_messages_request_created_idx
  on public.exchange_messages(exchange_request_id, created_at);

do $publication$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'exchange_messages'
  ) then
    alter publication supabase_realtime add table public.exchange_messages;
  end if;
end $publication$;


alter table public.exchange_requests
  drop constraint if exists exchange_requests_status_check;
alter table public.exchange_requests
  add constraint exchange_requests_status_check
  check (status in ('pending','negotiating','failed','not_selected','cancelled','completed'));

drop index if exists public.exchange_requests_one_pending_per_user;
create unique index if not exists exchange_requests_one_open_request_per_user
  on public.exchange_requests(listing_id, requester_id)
  where status in ('pending','negotiating');
create unique index if not exists exchange_requests_one_negotiation_per_listing
  on public.exchange_requests(listing_id)
  where status = 'negotiating';

alter table public.exchange_requests
  drop constraint if exists exchange_requests_offered_listing_id_fkey;
alter table public.exchange_requests
  alter column offered_listing_id set not null;
alter table public.exchange_requests
  add constraint exchange_requests_offered_listing_id_fkey
  foreign key (offered_listing_id) references public.listings(id) on delete restrict;

alter table public.exchange_requests
  add column if not exists selected_at timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists failed_at timestamptz,
  add column if not exists cash_from_owner integer not null default 0,
  add column if not exists owner_confirmed_at timestamptz,
  add column if not exists requester_confirmed_at timestamptz;

alter table public.exchange_requests
  drop constraint if exists exchange_requests_cash_direction_check;
alter table public.exchange_requests
  add constraint exchange_requests_cash_direction_check
  check (
    cash_from_requester between 0 and 99999999
    and cash_from_owner between 0 and 99999999
    and not (cash_from_requester > 0 and cash_from_owner > 0)
  );

drop policy if exists "Owners can respond to exchange requests" on public.exchange_requests;
drop policy if exists "Requesters can cancel exchange requests" on public.exchange_requests;
revoke update on public.exchange_requests from anon, authenticated;

drop policy if exists "Users can request exchanges" on public.exchange_requests;
create policy "Users can request exchanges" on public.exchange_requests
for insert to authenticated
with check (
  requester_id = (select auth.uid())
  and owner_id <> (select auth.uid())
  and status = 'pending'
  and exists (
    select 1 from public.listings target
    where target.id = exchange_requests.listing_id
      and target.seller_id = exchange_requests.owner_id
      and target.status = 'approved'
      and target.listing_type in ('trade','both')
      and (target.allow_cash_difference or (exchange_requests.cash_from_requester = 0 and exchange_requests.cash_from_owner = 0))
  )
  and (
    offered_listing_id is null
    or exists (
      select 1 from public.listings offered
      where offered.id = exchange_requests.offered_listing_id
        and offered.seller_id = (select auth.uid())
        and offered.status = 'approved'
        and offered.listing_type in ('trade','both')
    )
  )
);

drop policy if exists "Exchange participants can read chat" on public.exchange_messages;
drop policy if exists "Exchange participants can send chat" on public.exchange_messages;
drop policy if exists "Selected exchange participants can read chat" on public.exchange_messages;
drop policy if exists "Only negotiating participants can send chat" on public.exchange_messages;
create policy "Selected exchange participants can read chat"
on public.exchange_messages for select to authenticated
using (
  exists (
    select 1 from public.exchange_requests er
    where er.id = exchange_messages.exchange_request_id
      and (er.owner_id = (select auth.uid()) or er.requester_id = (select auth.uid()))
      and er.status in ('negotiating','failed','completed')
  )
);
drop policy if exists "Exchange participants can view exchanged items" on public.listings;
drop policy if exists "Anyone can view approved listings" on public.listings;
create policy "Anyone can view approved listings"
on public.listings for select
using (
  status = 'approved'
  or (select auth.uid()) = seller_id
  or (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  or exists (
    select 1 from public.exchange_requests er
    where (er.owner_id = (select auth.uid()) or er.requester_id = (select auth.uid()))
      and er.status in ('negotiating','failed','completed')
      and (er.listing_id = listings.id or er.offered_listing_id = listings.id)
  )
);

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

create or replace function public.select_exchange_candidate(p_request_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_listing_id uuid;
  v_offered_listing_id uuid;
  v_owner_id uuid;
  v_requester_id uuid;
  v_status text;
  v_listing_owner uuid;
begin
  if auth.uid() is null then raise exception 'ログインが必要です。'; end if;
  select er.listing_id, er.offered_listing_id, er.owner_id, er.requester_id, er.status
    into v_listing_id, v_offered_listing_id, v_owner_id, v_requester_id, v_status
  from public.exchange_requests er where er.id = p_request_id;
  if v_listing_id is null then raise exception '交換申請が見つかりません。'; end if;
  perform 1 from public.listings l where l.id = v_listing_id for update;
  if v_offered_listing_id is not null then perform 1 from public.listings l where l.id = v_offered_listing_id for update; end if;
  select l.seller_id into v_listing_owner from public.listings l
    where l.id = v_listing_id and l.status = 'approved' and l.listing_type in ('trade','both');
  if v_listing_owner is null or v_listing_owner <> auth.uid() or v_owner_id <> auth.uid() then
    raise exception 'この交換候補を選ぶ権限がありません。';
  end if;
  if v_status <> 'pending' then raise exception 'この候補は選択できる状態ではありません。'; end if;
  if v_offered_listing_id is not null and not exists (
    select 1 from public.listings l where l.id = v_offered_listing_id and l.seller_id = v_requester_id
      and l.status = 'approved' and l.listing_type in ('trade','both')
  ) then raise exception '希望者が交換に出した商品は現在交換できる状態ではありません。'; end if;
  if exists (select 1 from public.exchange_requests er where er.listing_id = v_listing_id and er.status = 'negotiating') then
    raise exception 'すでに別の希望者と交渉中です。';
  end if;
  update public.exchange_requests set status = 'negotiating', selected_at = now(), updated_at = now()
    where id = p_request_id and status = 'pending';
  if not found then raise exception '候補の選択に失敗しました。再読み込みしてください。'; end if;
  return p_request_id;
end;
$$;

create or replace function public.fail_exchange_negotiation(p_request_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_listing_id uuid;
begin
  if auth.uid() is null then raise exception 'ログインが必要です。'; end if;
  select er.listing_id into v_listing_id from public.exchange_requests er
    where er.id = p_request_id and (er.owner_id = auth.uid() or er.requester_id = auth.uid())
      and er.status = 'negotiating' for update;
  if v_listing_id is null then raise exception '交渉中の交換が見つからないか、操作する権限がありません。'; end if;
  update public.exchange_requests set status = 'failed', failed_at = now(), updated_at = now()
    where id = p_request_id and status = 'negotiating';
  return p_request_id;
end;
$$;

alter table public.listings drop constraint if exists listings_status_check;
alter table public.listings add constraint listings_status_check
  check (status in ('pending_review','approved','rejected','sold','exchanged'));

drop function if exists public.complete_exchange(uuid);

create or replace function public.confirm_exchange_completion(p_request_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_listing_id uuid;
  v_offered_listing_id uuid;
  v_owner_id uuid;
  v_requester_id uuid;
  v_status text;
  v_owner_confirmed_at timestamptz;
  v_requester_confirmed_at timestamptz;
begin
  if auth.uid() is null then raise exception 'ログインが必要です。'; end if;
  select er.listing_id, er.offered_listing_id into v_listing_id, v_offered_listing_id
    from public.exchange_requests er where er.id = p_request_id;
  if v_listing_id is null then raise exception '交換申請が見つかりません。'; end if;
  perform 1 from public.listings l where l.id = v_listing_id for update;
  if v_offered_listing_id is not null then perform 1 from public.listings l where l.id = v_offered_listing_id for update; end if;
  select er.owner_id, er.requester_id, er.status, er.owner_confirmed_at, er.requester_confirmed_at
    into v_owner_id, v_requester_id, v_status, v_owner_confirmed_at, v_requester_confirmed_at
    from public.exchange_requests er where er.id = p_request_id for update;
  if v_status <> 'negotiating' then raise exception 'この交換は完了確認できる状態ではありません。'; end if;
  if auth.uid() = v_owner_id then
    update public.exchange_requests set owner_confirmed_at = coalesce(owner_confirmed_at, now()), updated_at = now() where id = p_request_id;
  elsif auth.uid() = v_requester_id then
    update public.exchange_requests set requester_confirmed_at = coalesce(requester_confirmed_at, now()), updated_at = now() where id = p_request_id;
  else raise exception 'この交換を確認する権限がありません。'; end if;
  select er.owner_confirmed_at, er.requester_confirmed_at into v_owner_confirmed_at, v_requester_confirmed_at
    from public.exchange_requests er where er.id = p_request_id;
  if v_owner_confirmed_at is null or v_requester_confirmed_at is null then return 'waiting_for_other'; end if;
  if not exists (select 1 from public.listings l where l.id = v_listing_id and l.seller_id = v_owner_id and l.status = 'approved') then
    raise exception '募集している商品が現在交換できる状態ではありません。';
  end if;
  if v_offered_listing_id is not null and not exists (
    select 1 from public.listings l where l.id = v_offered_listing_id and l.seller_id = v_requester_id
      and l.status = 'approved' and l.listing_type in ('trade','both')
  ) then raise exception '希望者の商品が現在交換できる状態ではありません。'; end if;
  update public.exchange_requests set status = 'completed', completed_at = now(), updated_at = now()
    where id = p_request_id and status = 'negotiating';
  update public.listings set status = 'exchanged', updated_at = now() where id = v_listing_id and status = 'approved';
  if v_offered_listing_id is not null then
    update public.listings set status = 'exchanged', updated_at = now() where id = v_offered_listing_id and status = 'approved';
  end if;
  update public.exchange_requests set status = 'not_selected', updated_at = now()
    where listing_id = v_listing_id and status = 'pending';
  return 'completed';
end;
$$;

create or replace function public.cancel_exchange_request(p_request_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'ログインが必要です。'; end if;
  update public.exchange_requests set status = 'cancelled', updated_at = now()
    where id = p_request_id and requester_id = auth.uid() and status = 'pending';
  if not found then raise exception '取り消せる交換申請が見つかりません。'; end if;
  return p_request_id;
end;
$$;

create or replace function public.get_exchange_interest_counts(p_listing_ids uuid[])
returns table(listing_id uuid, interest_count bigint)
language sql stable security definer set search_path = ''
as $$
  select er.listing_id, count(*)::bigint
  from public.exchange_requests er
  join public.listings l on l.id = er.listing_id
  where l.status = 'approved'
    and er.status in ('pending','negotiating')
    and er.listing_id = any(coalesce(p_listing_ids, array[]::uuid[]))
  group by er.listing_id;
$$;

revoke all on function public.select_exchange_candidate(uuid) from public, anon;
revoke all on function public.fail_exchange_negotiation(uuid) from public, anon;
revoke all on function public.cancel_exchange_request(uuid) from public, anon;
revoke all on function public.confirm_exchange_completion(uuid) from public, anon;
grant execute on function public.select_exchange_candidate(uuid) to authenticated;
grant execute on function public.fail_exchange_negotiation(uuid) to authenticated;
grant execute on function public.cancel_exchange_request(uuid) to authenticated;
grant execute on function public.confirm_exchange_completion(uuid) to authenticated;
revoke all on function public.get_exchange_interest_counts(uuid[]) from public;
grant execute on function public.get_exchange_interest_counts(uuid[]) to anon, authenticated;

create index if not exists exchange_messages_sender_id_idx on public.exchange_messages(sender_id);
create index if not exists exchange_requests_offered_listing_id_idx on public.exchange_requests(offered_listing_id);
