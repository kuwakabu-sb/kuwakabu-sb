create or replace function public.admin_confirm_cod_collection(
  p_order_id uuid,
  p_collection_reference text
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_order public.marketplace_orders%rowtype;
  v_reference text := nullif(btrim(coalesce(p_collection_reference,'')), '');
  v_collection_amount integer;
begin
  if auth.uid() is null
     or ((select auth.jwt())->'app_metadata'->>'role') is distinct from 'admin' then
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

create or replace function public.admin_settle_platform_fee(
  p_fee_id uuid,
  p_status text,
  p_reference text,
  p_note text default null::text
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_fee public.platform_fee_ledger%rowtype;
  v_reference text := nullif(btrim(coalesce(p_reference, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null
     or ((select auth.jwt())->'app_metadata'->>'role') is distinct from 'admin' then
    raise exception '管理者権限が必要です。' using errcode = '42501';
  end if;

  if p_status not in ('paid', 'waived') then
    raise exception '更新できる状態ではありません。' using errcode = '22023';
  end if;

  if p_status = 'paid' and (v_reference is null or char_length(v_reference) > 120) then
    raise exception '入金確認番号・振込名義などの記録を入力してください。' using errcode = '22023';
  end if;

  if p_status = 'waived' and (v_note is null or char_length(v_note) < 5 or char_length(v_note) > 500) then
    raise exception '免除理由を5〜500文字で入力してください。' using errcode = '22023';
  end if;

  select * into v_fee
    from public.platform_fee_ledger
    where id = p_fee_id
    for update;

  if not found then
    raise exception '手数料記録が見つかりません。' using errcode = 'P0002';
  end if;

  if v_fee.status <> 'due' then
    raise exception 'この手数料はすでに処理されています。' using errcode = '23514';
  end if;

  update public.platform_fee_ledger
    set status = p_status,
        settled_at = now(),
        settled_by = auth.uid(),
        settlement_reference = case when p_status = 'paid' then v_reference else null end,
        settlement_note = case when p_status = 'waived' then v_note else null end
    where id = p_fee_id;
end;
$function$;
