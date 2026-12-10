
-- Order/payment foundation. No external funds are moved by this migration.
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete restrict,
  buyer_id uuid not null references auth.users(id) on delete restrict,
  seller_id uuid not null references auth.users(id) on delete restrict,
  listing_title text not null,
  item_amount integer not null check (item_amount > 0),
  shipping_amount integer not null default 0 check (shipping_amount >= 0),
  shipping_payer text not null default 'to_be_agreed'
    check (shipping_payer in ('buyer','seller','to_be_agreed')),
  payment_method text not null check (payment_method in ('paypay','cod')),
  payment_status text not null check (payment_status in ('pending','reported','confirmed','failed','cod_due','cod_collected','refunded')),
  status text not null check (status in ('awaiting_payment','awaiting_cod_delivery','payment_reported','paid','preparing_shipment','shipped','delivered','completed','cancelled','refunded')),
  fee_rate_bps integer not null default 300 check (fee_rate_bps = 300),
  fee_amount integer not null check (fee_amount >= 0),
  seller_net_amount integer not null check (seller_net_amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint orders_amount_math check (fee_amount = round(item_amount * fee_rate_bps / 10000.0)::integer),
  constraint orders_seller_net_math check (seller_net_amount = item_amount - fee_amount),
  constraint orders_different_parties check (buyer_id <> seller_id)
);

create unique index orders_one_open_per_listing
  on public.orders(listing_id)
  where status not in ('cancelled','refunded');
create index orders_buyer_created_idx on public.orders(buyer_id, created_at desc);
create index orders_seller_created_idx on public.orders(seller_id, created_at desc);

alter table public.orders enable row level security;
revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;
create policy "Order participants can read orders"
  on public.orders for select to authenticated
  using ((select auth.uid()) = buyer_id or (select auth.uid()) = seller_id
    or ((select auth.jwt())->'app_metadata'->>'role') = 'admin');

create table public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null check (char_length(event_type) between 1 and 60),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index order_events_order_created_idx on public.order_events(order_id, created_at);
alter table public.order_events enable row level security;
revoke all on public.order_events from anon, authenticated;
grant select on public.order_events to authenticated;
create policy "Order participants can read order events"
  on public.order_events for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_events.order_id
      and ((select auth.uid()) = o.buyer_id or (select auth.uid()) = o.seller_id
        or ((select auth.jwt())->'app_metadata'->>'role') = 'admin')
  ));

create table public.fee_ledger (
  id uuid primary key default gen_random_uuid(),
  source_type text not null check (source_type in ('sale','exchange')),
  source_id uuid not null,
  buyer_id uuid references auth.users(id) on delete restrict,
  seller_id uuid not null references auth.users(id) on delete restrict,
  gross_amount integer not null check (gross_amount >= 0),
  shipping_amount integer not null default 0 check (shipping_amount >= 0),
  fee_rate_bps integer not null default 300 check (fee_rate_bps = 300),
  fee_amount integer not null check (fee_amount >= 0),
  seller_net_amount integer not null check (seller_net_amount >= 0),
  status text not null default 'accrued' check (status in ('accrued','collected','reversed')),
  created_at timestamptz not null default now(),
  collected_at timestamptz,
  unique (source_type, source_id),
  constraint fee_ledger_math check (
    fee_amount = round(gross_amount * fee_rate_bps / 10000.0)::integer
    and seller_net_amount = gross_amount - fee_amount
  )
);
create index fee_ledger_seller_created_idx on public.fee_ledger(seller_id, created_at desc);
alter table public.fee_ledger enable row level security;
revoke all on public.fee_ledger from anon, authenticated;
grant select on public.fee_ledger to authenticated;
create policy "Admins can read fee ledger"
  on public.fee_ledger for select to authenticated
  using (((select auth.jwt())->'app_metadata'->>'role') = 'admin');

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  provider text not null check (provider in ('paypay','cod','manual')),
  provider_event_id text not null,
  event_type text not null,
  amount integer not null check (amount >= 0),
  received_at timestamptz not null default now(),
  unique (provider, provider_event_id)
);
alter table public.payment_events enable row level security;
revoke all on public.payment_events from anon, authenticated;

create or replace function public.create_sale_order(p_listing_id uuid, p_payment_method text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_listing public.listings%rowtype;
  v_order_id uuid;
  v_fee integer;
begin
  if v_user_id is null then
    raise exception 'ログインが必要です。' using errcode = '42501';
  end if;
  if p_payment_method not in ('paypay','cod') then
    raise exception '利用できない支払い方法です。' using errcode = '22023';
  end if;

  select * into v_listing
  from public.listings
  where id = p_listing_id
  for update;

  if not found or v_listing.status <> 'approved'
     or v_listing.listing_type = 'trade' or v_listing.price is null then
    raise exception 'この商品は購入できません。' using errcode = 'P0001';
  end if;
  if v_listing.seller_id = v_user_id then
    raise exception '自分の出品は購入できません。' using errcode = '42501';
  end if;

  select id into v_order_id from public.orders
  where listing_id = p_listing_id and status not in ('cancelled','refunded')
  limit 1;
  if v_order_id is not null then
    raise exception 'この商品はすでに注文手続き中です。' using errcode = '23505';
  end if;

  v_fee := round(v_listing.price * 300 / 10000.0)::integer;
  insert into public.orders (
    listing_id, buyer_id, seller_id, listing_title, item_amount,
    payment_method, payment_status, status, fee_amount, seller_net_amount
  ) values (
    v_listing.id, v_user_id, v_listing.seller_id, v_listing.title, v_listing.price,
    p_payment_method,
    case when p_payment_method = 'cod' then 'cod_due' else 'pending' end,
    case when p_payment_method = 'cod' then 'awaiting_cod_delivery' else 'awaiting_payment' end,
    v_fee, v_listing.price - v_fee
  ) returning id into v_order_id;

  insert into public.order_events(order_id, actor_id, event_type, details)
  values (v_order_id, v_user_id, 'order_created',
    jsonb_build_object('payment_method', p_payment_method, 'item_amount', v_listing.price,
      'shipping_amount_excluded_from_fee', true, 'fee_rate_bps', 300));
  return v_order_id;
end;
$function$;

revoke all on function public.create_sale_order(uuid,text) from public, anon;
grant execute on function public.create_sale_order(uuid,text) to authenticated;
