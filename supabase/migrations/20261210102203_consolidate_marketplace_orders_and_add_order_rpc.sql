-- Consolidate on marketplace_orders/platform_fee_ledger and add a secure order RPC.
-- The duplicate foundation tables were empty and are removed here.
drop function if exists public.create_sale_order(uuid,text);
drop table if exists public.payment_events;
drop table if exists public.order_events;
drop table if exists public.fee_ledger;
drop table if exists public.orders;

alter table public.marketplace_orders
  add column if not exists shipping_payer text not null default 'to_be_agreed'
    check (shipping_payer in ('buyer','seller','to_be_agreed')),
  add column if not exists fee_rate_basis_points integer not null default 300
    check (fee_rate_basis_points = 300),
  add column if not exists fee_amount integer generated always as
    (round(item_price * 300 / 10000.0)::integer) stored,
  add column if not exists seller_net_amount integer generated always as
    (item_price - round(item_price * 300 / 10000.0)::integer) stored;

create or replace function public.create_marketplace_order(
  p_listing_id uuid,
  p_payment_method text,
  p_buyer_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_listing public.listings%rowtype;
  v_order_id uuid;
  v_note text := nullif(btrim(coalesce(p_buyer_note, '')), '');
begin
  if v_user_id is null then
    raise exception 'ログインが必要です。' using errcode = '42501';
  end if;
  if p_payment_method is null or p_payment_method not in ('paypay','cod') then
    raise exception '利用できない支払い方法です。' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) > 1000 then
    raise exception '購入時メモは1000文字以内で入力してください。' using errcode = '22023';
  end if;

  select * into v_listing
  from public.listings
  where id = p_listing_id
  for update;

  if not found or v_listing.status <> 'approved'
     or v_listing.listing_type not in ('sale','both')
     or v_listing.price is null or v_listing.price <= 0 then
    raise exception 'この商品は購入できません。' using errcode = 'P0001';
  end if;
  if v_listing.seller_id = v_user_id then
    raise exception '自分の出品は購入できません。' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.marketplace_orders
    where listing_id = p_listing_id
      and order_status not in ('cancelled','rejected')
  ) then
    raise exception 'この商品はすでに注文手続き中、または取引済みです。' using errcode = '23505';
  end if;

  insert into public.marketplace_orders (
    listing_id, buyer_id, seller_id, listing_title_snapshot, item_price,
    shipping_payer, payment_method, payment_status, order_status, buyer_note
  ) values (
    v_listing.id, v_user_id, v_listing.seller_id, v_listing.title, v_listing.price,
    'to_be_agreed', p_payment_method,
    case when p_payment_method = 'cod' then 'cod_pending' else 'pending' end,
    'pending_seller_acceptance', v_note
  ) returning id into v_order_id;

  insert into public.marketplace_order_events (
    order_id, actor_id, event_type, to_order_status, to_payment_status, note
  ) values (
    v_order_id, v_user_id, 'order_created', 'pending_seller_acceptance',
    case when p_payment_method = 'cod' then 'cod_pending' else 'pending' end,
    '購入申請を作成'
  );
  return v_order_id;
exception
  when unique_violation then
    raise exception 'この商品はすでに注文手続き中、または取引済みです。' using errcode = '23505';
end;
$function$;

revoke all on function public.create_marketplace_order(uuid,text,text) from public, anon;
grant execute on function public.create_marketplace_order(uuid,text,text) to authenticated;
