
create table public.marketplace_orders (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete restrict,
  buyer_id uuid not null references auth.users(id) on delete restrict,
  seller_id uuid not null references auth.users(id) on delete restrict,
  listing_title_snapshot text not null,
  item_price integer not null check (item_price > 0),
  shipping_amount integer not null default 0 check (shipping_amount >= 0),
  payment_method text not null check (payment_method in ('paypay', 'cod')),
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'buyer_reported', 'confirmed', 'cod_pending', 'cod_collected', 'refunded')),
  order_status text not null default 'pending_seller_acceptance'
    check (order_status in ('pending_seller_acceptance', 'accepted', 'shipped', 'completed', 'cancelled', 'rejected', 'disputed')),
  shipping_carrier text,
  tracking_number text,
  buyer_note text,
  seller_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  accepted_at timestamptz,
  shipped_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  constraint marketplace_orders_distinct_parties check (buyer_id <> seller_id)
);

create unique index marketplace_orders_one_active_per_listing
  on public.marketplace_orders(listing_id)
  where order_status not in ('cancelled', 'rejected');

create index marketplace_orders_buyer_created_idx
  on public.marketplace_orders(buyer_id, created_at desc);
create index marketplace_orders_seller_created_idx
  on public.marketplace_orders(seller_id, created_at desc);

create table public.marketplace_order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.marketplace_orders(id) on delete restrict,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  from_order_status text,
  to_order_status text,
  from_payment_status text,
  to_payment_status text,
  note text,
  created_at timestamptz not null default now()
);

create index marketplace_order_events_order_created_idx
  on public.marketplace_order_events(order_id, created_at asc);

create table public.platform_fee_ledger (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.marketplace_orders(id) on delete restrict,
  exchange_request_id uuid references public.exchange_requests(id) on delete restrict,
  payer_id uuid not null references auth.users(id) on delete restrict,
  fee_kind text not null check (fee_kind in ('sale', 'exchange_difference')),
  base_amount integer not null check (base_amount >= 0),
  rate_basis_points integer not null default 300 check (rate_basis_points = 300),
  fee_amount integer not null check (fee_amount >= 0),
  status text not null default 'due' check (status in ('due', 'paid', 'waived')),
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  constraint platform_fee_ledger_one_source check (
    (order_id is not null and exchange_request_id is null and fee_kind = 'sale')
    or
    (order_id is null and exchange_request_id is not null and fee_kind = 'exchange_difference')
  )
);

create unique index platform_fee_ledger_order_sale_unique
  on public.platform_fee_ledger(order_id) where order_id is not null;
create unique index platform_fee_ledger_exchange_unique
  on public.platform_fee_ledger(exchange_request_id) where exchange_request_id is not null;
create index platform_fee_ledger_payer_status_idx
  on public.platform_fee_ledger(payer_id, status, created_at desc);

alter table public.marketplace_orders enable row level security;
alter table public.marketplace_order_events enable row level security;
alter table public.platform_fee_ledger enable row level security;

revoke all on public.marketplace_orders from anon, authenticated;
revoke all on public.marketplace_order_events from anon, authenticated;
revoke all on public.platform_fee_ledger from anon, authenticated;

grant select on public.marketplace_orders to authenticated;
grant select on public.marketplace_order_events to authenticated;
grant select on public.platform_fee_ledger to authenticated;

create policy "Order participants can read orders"
  on public.marketplace_orders for select to authenticated
  using ((select auth.uid()) = buyer_id or (select auth.uid()) = seller_id
    or ((select auth.jwt())->'app_metadata'->>'role') = 'admin');

create policy "Order participants can read order events"
  on public.marketplace_order_events for select to authenticated
  using (
    exists (
      select 1 from public.marketplace_orders o
      where o.id = marketplace_order_events.order_id
        and ((select auth.uid()) = o.buyer_id or (select auth.uid()) = o.seller_id
          or ((select auth.jwt())->'app_metadata'->>'role') = 'admin')
    )
  );

create policy "Fee payers and admins can read fee ledger"
  on public.platform_fee_ledger for select to authenticated
  using ((select auth.uid()) = payer_id
    or ((select auth.jwt())->'app_metadata'->>'role') = 'admin');
