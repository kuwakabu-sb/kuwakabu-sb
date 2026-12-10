-- KUWAKABU SB: buyer-to-seller inquiries (no payments or off-platform contact disclosure)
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

alter table public.listing_inquiries add column if not exists seller_reply text check (seller_reply is null or char_length(seller_reply) between 1 and 2000);
alter table public.listing_inquiries add column if not exists replied_at timestamptz;

alter table public.listing_inquiries enable row level security;

drop policy if exists "Buyers can send inquiries for active listings" on public.listing_inquiries;
create policy "Buyers can send inquiries for active listings"
  on public.listing_inquiries for insert to authenticated
  with check (
    buyer_id = auth.uid()
    and buyer_id <> seller_id
    and exists (
      select 1 from public.listings l
      where l.id = listing_id and l.seller_id = listing_inquiries.seller_id
        and l.status = 'approved'
    )
  );

drop policy if exists "Participants can read their inquiries" on public.listing_inquiries;
create policy "Participants can read their inquiries"
  on public.listing_inquiries for select to authenticated
  using (auth.uid() = buyer_id or auth.uid() = seller_id);

drop policy if exists "Sellers can update inquiry replies" on public.listing_inquiries;
create policy "Sellers can update inquiry replies"
  on public.listing_inquiries for update to authenticated
  using (auth.uid() = seller_id)
  with check (auth.uid() = seller_id);


-- Sellers may only transition their own published listings to sold.
drop policy if exists "Sellers can mark own approved listings sold" on public.listings;
create policy "Sellers can mark own approved listings sold"
  on public.listings for update to authenticated
  using (auth.uid() = seller_id and status = 'approved')
  with check (auth.uid() = seller_id and status = 'sold');

-- Only authenticated participants can access inquiry records.
revoke all on public.listing_inquiries from anon, authenticated;
grant select, insert on public.listing_inquiries to authenticated;
grant update (read_at, seller_reply, replied_at) on public.listing_inquiries to authenticated;


-- Limit inquiry access to signed-in participants only.
revoke all on public.listing_inquiries from anon, authenticated;
grant select, insert on public.listing_inquiries to authenticated;
grant update (read_at, seller_reply, replied_at) on public.listing_inquiries to authenticated;

-- Sellers may only mark their own approved listings as sold.
drop policy if exists "Sellers can mark own approved listings sold" on public.listings;
create policy "Sellers can mark own approved listings sold" on public.listings
  for update to authenticated
  using (auth.uid() = seller_id and status = 'approved')
  with check (auth.uid() = seller_id and status = 'sold');

-- Admins can approve or reject pending listings.
drop policy if exists "Admins can review listings" on public.listings;
create policy "Admins can review listings" on public.listings
  for update to authenticated
  using ((auth.jwt()->'app_metadata'->>'role') = 'admin' and status = 'pending_review')
  with check ((auth.jwt()->'app_metadata'->>'role') = 'admin' and status in ('approved','rejected'));
