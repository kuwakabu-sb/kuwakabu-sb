
create or replace function public.set_marketplace_order_shipping(
  p_order_id uuid,
  p_shipping_amount integer,
  p_shipping_payer text
)
returns void
language plpgsql
security definer
set search_path = ''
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
    set shipping_amount=p_shipping_amount, shipping_payer=p_shipping_payer, updated_at=now()
    where id=p_order_id;
  insert into public.marketplace_order_events(order_id,actor_id,event_type,note)
    values(p_order_id,v_user_id,'shipping_terms_set',
      '送料：' || p_shipping_amount::text || '円 / 負担者：' || p_shipping_payer);
end;
$function$;
