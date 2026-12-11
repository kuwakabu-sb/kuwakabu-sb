-- Live-listing death-on-arrival terms. Existing rows remain "not_specified"
-- so buyers can identify legacy listings whose seller did not record a policy.
alter table public.listings
  add column if not exists dead_on_arrival_policy text not null default 'not_specified';
alter table public.listings
  add column if not exists dead_on_arrival_details text;
alter table public.listings
  drop constraint if exists listings_dead_on_arrival_policy_check;
alter table public.listings
  add constraint listings_dead_on_arrival_policy_check
  check (dead_on_arrival_policy in ('not_specified', 'guarantee', 'no_guarantee'));

-- KUWAKABU SB: buyer-to-seller inquiries.
-- This feature sends private messages only; it does not process payments or confirm purchases.
create table if not exists public.listing_inquiries (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  seller_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (char_length(message) between 5 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  seller_reply text check (seller_reply is null or char_length(seller_reply) between 1 and 2000),
  replied_at timestamptz
);

create index if not exists listing_inquiries_seller_idx
  on public.listing_inquiries(seller_id, created_at desc);
create index if not exists listing_inquiries_buyer_idx
  on public.listing_inquiries(buyer_id, created_at desc);
create index if not exists listing_inquiries_listing_idx
  on public.listing_inquiries(listing_id);

alter table public.listing_inquiries
  add column if not exists seller_reply text
  check (seller_reply is null or char_length(seller_reply) between 1 and 2000);
alter table public.listing_inquiries
  add column if not exists replied_at timestamptz;

alter table public.listing_inquiries enable row level security;

drop policy if exists "Buyers can send inquiries for active listings" on public.listing_inquiries;
create policy "Buyers can send inquiries for active listings"
  on public.listing_inquiries for insert to authenticated
  with check (
    buyer_id = (select auth.uid())
    and buyer_id <> seller_id
    and exists (
      select 1 from public.listings l
      where l.id = listing_id
        and l.seller_id = listing_inquiries.seller_id
        and l.status = 'approved'
    )
  );

drop policy if exists "Participants can read their inquiries" on public.listing_inquiries;
create policy "Participants can read their inquiries"
  on public.listing_inquiries for select to authenticated
  using ((select auth.uid()) = buyer_id or (select auth.uid()) = seller_id);

drop policy if exists "Sellers can update inquiry replies" on public.listing_inquiries;
create policy "Sellers can update inquiry replies"
  on public.listing_inquiries for update to authenticated
  using ((select auth.uid()) = seller_id)
  with check ((select auth.uid()) = seller_id);

-- No anonymous access; sellers can update only the reply/read timestamp columns.
revoke all on public.listing_inquiries from anon, authenticated;
grant select, insert on public.listing_inquiries to authenticated;
grant update (read_at, seller_reply, replied_at) on public.listing_inquiries to authenticated;
