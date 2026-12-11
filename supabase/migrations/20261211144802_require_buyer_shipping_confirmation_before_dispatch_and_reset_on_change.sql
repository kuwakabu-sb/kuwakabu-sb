create or replace function public.set_marketplace_order_shipping(
  p_order_id uuid,
  p_shipping_amount integer,
  p_shipping_payer text
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_order public.marketplace_orders%rowtype;
begin
  if v_user_id is null then
    raise exception 'ログインが必要です。' using errcode = '42501';
  end if;
  if p_shipping_amount is null or p_shipping_amount < 0 or p_shipping_amount > 99999999
     or p_shipping_payer is null or p_shipping_payer not in ('buyer','seller') then
    raise exception '送料と送料負担者を正しく指定してください。' using errcode = '22023';
  end if;
  select * into v_order from public.marketplace_orders where id=p_order_id for update;
  if not found or v_order.seller_id <> v_user_id then
    raise exception '出品者のみ送料を設定できます。' using errcode = '42501';
  end if;
  if v_order.order_status <> 'accepted' then
    raise exception '承認済みの注文のみ送料を設定できます。' using errcode = '23514';
  end if;
  update public.marketplace_orders
    set shipping_amount=p_shipping_amount,
        shipping_payer=p_shipping_payer,
        shipping_terms_confirmed_at = null,
        updated_at=now()
    where id=p_order_id;
  insert into public.marketplace_order_events(order_id,actor_id,event_type,note)
    values(p_order_id,v_user_id,'shipping_terms_set',
      '送料：' || p_shipping_amount::text || '円 / 負担者：' || p_shipping_payer ||
      ' / 購入者の再確認が必要');
end;
$function$;

create or replace function public.update_marketplace_order(
  p_order_id uuid,
  p_action text,
  p_shipping_carrier text default null,
  p_tracking_number text default null
)
returns void
language plpgsql
security definer
set search_path to ''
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
    if v_order.shipping_payer not in ('buyer','seller') then
      raise exception '発送前に送料と送料負担者を設定してください。' using errcode = '23514';
    end if;
    if v_order.shipping_terms_confirmed_at is null then
      raise exception '購入者が送料条件を確認するまで発送できません。' using errcode = '23514';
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
