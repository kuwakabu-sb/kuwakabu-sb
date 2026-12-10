create or replace function private.guard_exchange_request_listing_availability()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform 1
  from public.listings l
  where l.id in (new.listing_id, new.offered_listing_id)
  order by l.id
  for update;

  if exists (
    select 1
    from public.marketplace_orders o
    where o.listing_id in (new.listing_id, new.offered_listing_id)
      and o.order_status not in ('cancelled', 'rejected', 'completed')
  ) then
    raise exception '購入手続き中の商品は交換申請に使用できません。'
      using errcode = '23505';
  end if;
  return new;
end;
$function$;

revoke all on function private.guard_exchange_request_listing_availability()
  from public, anon, authenticated;
drop trigger if exists guard_exchange_request_listing_availability
  on public.exchange_requests;
create trigger guard_exchange_request_listing_availability
before insert on public.exchange_requests
for each row execute function private.guard_exchange_request_listing_availability();

create or replace function public.create_marketplace_order(
  p_listing_id uuid, p_payment_method text, p_buyer_note text default null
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
  if v_user_id is null then raise exception 'ログインが必要です。' using errcode = '42501'; end if;
  if p_payment_method is null or p_payment_method not in ('paypay','cod') then
    raise exception '利用できない支払い方法です。' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) > 1000 then
    raise exception '購入時メモは1000文字以内で入力してください。' using errcode = '22023';
  end if;
  select * into v_listing from public.listings where id = p_listing_id for update;
  if not found or v_listing.status <> 'approved'
     or v_listing.listing_type not in ('sale','both')
     or v_listing.price is null or v_listing.price <= 0 then
    raise exception 'この商品は購入できません。' using errcode = 'P0001';
  end if;
  if v_listing.seller_id = v_user_id then
    raise exception '自分の出品は購入できません。' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.exchange_requests er
    where (er.listing_id = p_listing_id or er.offered_listing_id = p_listing_id)
      and er.status = 'negotiating'
  ) then
    raise exception 'この商品は交換交渉中のため購入できません。' using errcode = '23505';
  end if;
  if exists (
    select 1 from public.marketplace_orders
    where listing_id = p_listing_id and order_status not in ('cancelled','rejected')
  ) then
    raise exception 'この商品はすでに注文手続き中、または取引済みです。' using errcode = '23505';
  end if;
  insert into public.marketplace_orders (
    listing_id,buyer_id,seller_id,listing_title_snapshot,item_price,
    shipping_payer,payment_method,payment_status,order_status,buyer_note
  ) values (
    v_listing.id,v_user_id,v_listing.seller_id,v_listing.title,v_listing.price,
    'to_be_agreed',p_payment_method,
    case when p_payment_method='cod' then 'cod_pending' else 'pending' end,
    'pending_seller_acceptance',v_note
  ) returning id into v_order_id;
  insert into public.marketplace_order_events (
    order_id,actor_id,event_type,to_order_status,to_payment_status,note
  ) values (
    v_order_id,v_user_id,'order_created','pending_seller_acceptance',
    case when p_payment_method='cod' then 'cod_pending' else 'pending' end,
    '購入申請を作成'
  );
  return v_order_id;
exception when unique_violation then
  raise exception 'この商品はすでに注文手続き中、または取引済みです。' using errcode = '23505';
end;
$function$;

create or replace function public.select_exchange_candidate(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_listing_id uuid;
  v_offered_listing_id uuid;
  v_owner_id uuid;
  v_requester_id uuid;
  v_status text;
  v_listing_owner uuid;
begin
  if auth.uid() is null then raise exception 'ログインが必要です。'; end if;
  select er.listing_id,er.offered_listing_id,er.owner_id,er.requester_id,er.status
    into v_listing_id,v_offered_listing_id,v_owner_id,v_requester_id,v_status
  from public.exchange_requests er where er.id=p_request_id;
  if v_listing_id is null then raise exception '交換申請が見つかりません。'; end if;
  perform 1 from public.listings l
    where l.id in (v_listing_id,v_offered_listing_id)
    order by l.id for update;
  select l.seller_id into v_listing_owner from public.listings l
    where l.id=v_listing_id and l.status='approved' and l.listing_type in ('trade','both');
  if v_listing_owner is null or v_listing_owner<>auth.uid() or v_owner_id<>auth.uid() then
    raise exception 'この交換候補を選ぶ権限がありません。';
  end if;
  if v_status<>'pending' then raise exception 'この候補は選択できる状態ではありません。'; end if;
  if v_offered_listing_id is not null and not exists (
    select 1 from public.listings l
    where l.id=v_offered_listing_id and l.seller_id=v_requester_id
      and l.status='approved' and l.listing_type in ('trade','both')
  ) then raise exception '希望者が交換に出した商品は現在交換できる状態ではありません。'; end if;
  if exists (
    select 1 from public.marketplace_orders o
    where o.listing_id in (v_listing_id,v_offered_listing_id)
      and o.order_status not in ('cancelled','rejected','completed')
  ) then raise exception '購入手続き中の商品は交換候補に選べません。'; end if;
  if exists (
    select 1 from public.exchange_requests er
    where er.listing_id=v_listing_id and er.status='negotiating'
  ) then raise exception 'すでに別の希望者と交渉中です。'; end if;
  update public.exchange_requests
    set status='negotiating',selected_at=now(),updated_at=now()
    where id=p_request_id and status='pending';
  if not found then raise exception '候補の選択に失敗しました。再読み込みしてください。'; end if;
  return p_request_id;
end;
$function$;
