create or replace function public.cancel_pending_marketplace_order(p_order_id uuid)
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

  select * into v_order
  from public.marketplace_orders
  where id = p_order_id
  for update;

  if not found or v_order.buyer_id <> v_user_id then
    raise exception '購入者本人のみ申請を取り消せます。' using errcode = '42501';
  end if;

  if v_order.order_status <> 'pending_seller_acceptance' then
    raise exception '出品者の承認前の注文申請のみ取り消せます。' using errcode = '23514';
  end if;

  update public.marketplace_orders
  set order_status = 'cancelled',
      cancelled_at = now(),
      updated_at = now()
  where id = p_order_id;

  insert into public.marketplace_order_events (
    order_id, actor_id, event_type,
    from_order_status, to_order_status, note
  ) values (
    p_order_id, v_user_id, 'buyer_cancelled',
    'pending_seller_acceptance', 'cancelled', '購入者が承認前の申請を取り消し'
  );
end;
$function$;

revoke all on function public.cancel_pending_marketplace_order(uuid) from public, anon;
grant execute on function public.cancel_pending_marketplace_order(uuid) to authenticated;
