
create or replace function private.record_marketplace_sale_fee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.order_status = 'completed' and old.order_status is distinct from 'completed' then
    if new.payment_status not in ('confirmed','cod_collected') then
      raise exception '支払い確認前の注文は完了できません。' using errcode = '23514';
    end if;

    update public.listings
      set status='sold', updated_at=now()
      where id=new.listing_id and status='approved';
    if not found then
      raise exception 'この出品は現在販売完了にできない状態です。' using errcode = '23514';
    end if;

    insert into public.platform_fee_ledger (
      order_id, exchange_request_id, payer_id, fee_kind,
      base_amount, rate_basis_points, fee_amount, status
    ) values (
      new.id, null, new.seller_id, 'sale',
      new.item_price, 300,
      round(new.item_price * 300 / 10000.0)::integer,
      'due'
    )
    on conflict (order_id) where order_id is not null do nothing;
  end if;
  return new;
end;
$function$;
