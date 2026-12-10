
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
  v_collection_amount integer;
begin
  if ((select auth.jwt())->'app_metadata'->>'role') is distinct from 'admin' then
    raise exception '管理者権限が必要です。' using errcode = '42501';
  end if;
  if v_reference is null or char_length(v_reference) > 120 then
    raise exception '集金確認番号を入力してください。' using errcode = '22023';
  end if;
  select * into v_order from public.marketplace_orders where id=p_order_id for update;
  if not found or v_order.payment_method <> 'cod'
     or v_order.payment_status <> 'cod_pending' or v_order.order_status <> 'shipped'
     or v_order.shipping_payer not in ('buyer','seller') then
    raise exception 'この注文は着払い集金を確認できる状態ではありません。' using errcode = '23514';
  end if;

  v_collection_amount := v_order.item_price +
    case when v_order.shipping_payer = 'buyer' then v_order.shipping_amount else 0 end;
  insert into private.marketplace_payment_events(order_id,provider,provider_event_id,event_type,amount)
    values(p_order_id,'cod',v_reference,'cod_collection_confirmed',v_collection_amount);
  update public.marketplace_orders set payment_status='cod_collected', updated_at=now()
    where id=p_order_id;
  insert into public.marketplace_order_events(order_id,actor_id,event_type,from_payment_status,to_payment_status,note)
    values(p_order_id,auth.uid(),'cod_collection_confirmed','cod_pending','cod_collected',
      v_reference || ' / 集金額：' || v_collection_amount::text || '円');
end;
$function$;
