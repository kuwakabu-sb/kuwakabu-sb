
alter table public.listings
  add column if not exists listing_type text not null default 'sale',
  add column if not exists trade_want text,
  add column if not exists allow_cash_difference boolean not null default false;

alter table public.listings drop constraint if exists listings_listing_type_check;
alter table public.listings add constraint listings_listing_type_check
  check (listing_type in ('sale','trade','both'));

alter table public.listings alter column price drop not null;
alter table public.listings drop constraint if exists listings_price_check;
alter table public.listings add constraint listings_price_check
  check (price is null or (price > 0 and price <= 99999999));

alter table public.listings drop constraint if exists listings_trade_want_check;
alter table public.listings add constraint listings_trade_want_check
  check (
    (listing_type = 'sale' and trade_want is null)
    or (listing_type in ('trade','both') and trade_want is not null and char_length(trade_want) between 5 and 1000)
  );

create table if not exists public.exchange_requests (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  requester_id uuid not null references auth.users(id) on delete cascade,
  offer_description text not null check (char_length(offer_description) between 5 and 1500),
  cash_from_requester integer not null default 0 check (cash_from_requester between 0 and 99999999),
  status text not null default 'pending' check (status in ('pending','accepted','rejected','cancelled','completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exchange_request_different_users check (owner_id <> requester_id)
);

create index if not exists exchange_requests_owner_created_idx
  on public.exchange_requests(owner_id, created_at desc);
create index if not exists exchange_requests_requester_created_idx
  on public.exchange_requests(requester_id, created_at desc);
create unique index if not exists exchange_requests_one_pending_per_user
  on public.exchange_requests(listing_id, requester_id) where status = 'pending';

alter table public.exchange_requests enable row level security;
revoke all on public.exchange_requests from anon, authenticated;
grant select, insert on public.exchange_requests to authenticated;
grant update (status) on public.exchange_requests to authenticated;

drop policy if exists "Exchange participants can read requests" on public.exchange_requests;
create policy "Exchange participants can read requests"
  on public.exchange_requests for select to authenticated
  using (owner_id = (select auth.uid()) or requester_id = (select auth.uid()));

drop policy if exists "Users can request exchanges" on public.exchange_requests;
create policy "Users can request exchanges"
  on public.exchange_requests for insert to authenticated
  with check (
    requester_id = (select auth.uid())
    and owner_id <> (select auth.uid())
    and status = 'pending'
    and exists (
      select 1 from public.listings l
      where l.id = listing_id
        and l.seller_id = owner_id
        and l.status = 'approved'
        and l.listing_type in ('trade','both')
    )
  );

drop policy if exists "Owners can respond to exchange requests" on public.exchange_requests;
create policy "Owners can respond to exchange requests"
  on public.exchange_requests for update to authenticated
  using (owner_id = (select auth.uid()) and status = 'pending')
  with check (owner_id = (select auth.uid()) and status in ('accepted','rejected'));

drop policy if exists "Requesters can cancel exchange requests" on public.exchange_requests;
create policy "Requesters can cancel exchange requests"
  on public.exchange_requests for update to authenticated
  using (requester_id = (select auth.uid()) and status = 'pending')
  with check (requester_id = (select auth.uid()) and status = 'cancelled');
