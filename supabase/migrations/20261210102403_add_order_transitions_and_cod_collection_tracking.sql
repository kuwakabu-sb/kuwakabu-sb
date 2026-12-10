
create table public.marketplace_payment_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.marketplace_orders(id) on delete restrict,
  provider text not null check (provider in ('paypay','cod','manual')),
  provider_event_id text not null,
  event_type text not null,
  amount integer not null check (amount >= 0),
  received_at timestamptz not null default now(),
  unique (provider, provider_event_id)
);
alter table public.marketplace_payment_events enable row level security;
revoke all on public.marketplace_payment_events from anon, authenticated;

create or replace function public.update_marketplace_order(
  p_order_id uuid,
  p_action text,
  p_shipping_carrier text default null,
  p_tracking_number text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_order public.marketplace_orders%rowtype;
  v_carrier text := nullif(btrim(coalesce(p_shipping_carrier,'')), '');
  v_tracking text := nullif(btrim(coalesce(p_tracking_number,'')), '');
begin
  if v_user_id is null then
    raise exception 'ログインが必要です。' using errcode = '42501';
  end if;
  select * into v_order from public.marketplace_orders where id = p_order_id for update;
  if not found then raise exception '注文が見つかりません。' using errcode = 'P0002'; end if;

  if p_action in ('accept','reject','ship') then
    if v_order.seller_id <> v_user_id then
      raise exception '出品者のみ操作できます。' using errcode = '42501';
    end if;
  elsif p_action = 'complete' then
    if v_order.buyer_id <> v_user_id then
      raise exception '購入者のみ取引完了を確認できます。' using errcode = '42501';
    end if;
  else
    raise exception '無効な操作です。' using errcode = '22023';
  end if;

  if p_action = 'accept' then
    if v_order.order_status <> 'pending_seller_acceptance' then
      raise exception 'この注文は承認できる状態ではありません。' using errcode = '23514';
    end if;
    update public.marketplace_orders set order_status='accepted', accepted_at=now(), updated_at=now()
      where id=p_order_id;
    insert into public.marketplace_order_events(order_id,actor_id,event_type,from_order_status,to_order_status)
      values(p_order_id,v_user_id,'seller_accepted',v_order.order_status,'accepted');

  elsif p_action = 'reject' then
    if v_order.order_status <> 'pending_seller_acceptance' then
      raise exception 'この注文は辞退できる状態ではありません。' using errcode = '23514';
    end if;
    update public.marketplace_orders set order_status='rejected', cancelled_at=now(), updated_at=now()
      where id=p_order_id;
    insert into public.marketplace_order_events(order_id,actor_id,event_type,from_order_status,to_order_status)
      values(p_order_id,v_user_id,'seller_rejected',v_order.order_status,'rejected');

  elsif p_action = 'ship' then
    if v_order.order_status <> 'accepted' then
      raise exception '承認済みの注文のみ発送できます。' using errcode = '23514';
    end if;
    if v_order.payment_method = 'paypay' and v_order.payment_status <> 'confirmed' then
      raise exception 'PayPayの入金確認前は発送できません。' using errcode = '23514';
    end if;
    if v_carrier is null or char_length(v_carrier) > 80
       or v_tracking is null or char_length(v_tracking) > 100 then
      raise exception '配送会社と追跡番号を正しく入力してください。' using errcode = '22023';
    end if;
    update public.marketplace_orders set order_status='shipped',
      shipping_carrier=v_carrier, tracking_number=v_tracking, shipped_at=now(), updated_at=now()
      where id=p_order_id;
    insert into public.marketplace_order_events(order_id,actor_id,event_type,from_order_status,to_order_status,note)
      values(p_order_id,v_user_id,'seller_shipped',v_order.order_status,'shipped',v_carrier || ' / ' || v_tracking);

  elsif p_action = 'complete' then
    if v_order.order_status <> 'shipped' then
      raise exception '発送済みの注文のみ完了できます。' using errcode = '23514';
    end if;
    if v_order.payment_status not in ('confirmed','cod_collected') then
      raise exception '支払い・着払い集金の確認がまだ完了していません。' using errcode = '23514';
    end if;
    update public.marketplace_orders set order_status='completed', completed_at=now(), updated_at=now()
      where id=p_order_id;
    insert into public.marketplace_order_events(order_id,actor_id,event_type,from_order_status,to_order_status)
      values(p_order_id,v_user_id,'buyer_completed',v_order.order_status,'completed');
  end if;
end;
$function$;

revoke all on function public.update_marketplace_order(uuid,text,text,text) from public, anon;
grant execute on function public.update_marketplace_order(uuid,text,text,text) to authenticated;

create or replace function public.admin_confirm_cod_collection(
  p_order_id uuid,
  p_collection_reference text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.marketplace_orders%rowtype;
  v_reference text := nullif(btrim(coalesce(p_collection_reference,'')), '');
begin
  if ((select auth.jwt())->'app_metadata'->>'role') <> 'admin' then
    raise exception '管理者権限が必要です。' using errcode = '42501';
  end if;
  if v_reference is null or char_length(v_reference) > 120 then
    raise exception '集金確認番号を入力してください。' using errcode = '22023';
  end if;
  select * into v_order from public.marketplace_orders where id=p_order_id for update;
  if not found or v_order.payment_method <> 'cod'
     or v_order.payment_status <> 'cod_pending' or v_order.order_status <> 'shipped' then
    raise exception 'この注文は着払い集金を確認できる状態ではありません。' using errcode = '23514';
  end if;

  insert into public.marketplace_payment_events(order_id,provider,provider_event_id,event_type,amount)
    values(p_order_id,'cod',v_reference,'cod_collection_confirmed',v_order.item_price + v_order.shipping_amount);
  update public.marketplace_orders set payment_status='cod_collected', updated_at=now()
    where id=p_order_id;
  insert into public.marketplace_order_events(order_id,actor_id,event_type,from_payment_status,to_payment_status,note)
    values(p_order_id,auth.uid(),'cod_collection_confirmed','cod_pending','cod_collected',v_reference);
end;
$function$;

revoke all on function public.admin_confirm_cod_collection(uuid,text) from public, anon;
grant execute on function public.admin_confirm_cod_collection(uuid,text) to authenticated;
