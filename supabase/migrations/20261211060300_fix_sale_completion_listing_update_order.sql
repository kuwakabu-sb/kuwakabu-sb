-- Fix sale completion ordering: calculate fee before order update, mark listing sold after it.
create or replace function private.record_marketplace_sale_fee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_paused boolean;
  v_rate integer;
  v_fee integer;
begin
  if new.order_status = 'completed' and old.order_status is distinct from 'completed' then
    if new.payment_status not in ('confirmed','cod_collected') then
      raise exception '支払い確認前の注文は完了できません。' using errcode = '23514';
    end if;

    select fees_paused, fee_rate_basis_points
      into v_paused, v_rate
      from private.platform_fee_settings
      where singleton = true;
    if not found then
      raise exception '運営手数料設定がありません。' using errcode = '55000';
    end if;

    if v_paused then
      new.fee_rate_basis_points := 0;
      new.fee_amount := 0;
      new.seller_net_amount := new.item_price;
    else
      v_fee := round(new.item_price::numeric * v_rate / 10000)::integer;
      new.fee_rate_basis_points := v_rate;
      new.fee_amount := v_fee;
      new.seller_net_amount := new.item_price - v_fee;
      insert into public.platform_fee_ledger
        (order_id,payer_id,fee_kind,base_amount,rate_basis_points,fee_amount,status)
      values
        (new.id,new.seller_id,'sale',new.item_price,v_rate,v_fee,'due')
      on conflict do nothing;
    end if;
  end if;
  return new;
end;
$function$;

create or replace function private.mark_listing_sold_after_order_completion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.order_status = 'completed' and old.order_status is distinct from 'completed' then
    update public.listings
      set status = 'sold', updated_at = pg_catalog.now()
      where id = new.listing_id and status = 'approved';
    if not found then
      raise exception 'この出品は現在販売完了にできない状態です。' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists marketplace_order_mark_listing_sold on public.marketplace_orders;
create trigger marketplace_order_mark_listing_sold
after update of order_status on public.marketplace_orders
for each row execute function private.mark_listing_sold_after_order_completion();
