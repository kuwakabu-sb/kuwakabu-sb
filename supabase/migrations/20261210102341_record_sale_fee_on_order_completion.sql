alter table public.platform_fee_ledger
  add constraint platform_fee_ledger_amount_math
  check (fee_amount = round(base_amount * rate_basis_points / 10000.0)::integer);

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

revoke all on function private.record_marketplace_sale_fee() from public, anon, authenticated;
drop trigger if exists marketplace_order_record_fee on public.marketplace_orders;
create trigger marketplace_order_record_fee
before update of order_status on public.marketplace_orders
for each row execute function private.record_marketplace_sale_fee();
