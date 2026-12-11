create or replace function private.require_shipping_terms_confirmation()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.order_status = 'shipped' and old.order_status is distinct from 'shipped' then
    if new.shipping_terms_confirmed_at is null then
      raise exception '購入者が送料条件を確認するまで発送済みにできません。' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists marketplace_order_require_shipping_confirmation on public.marketplace_orders;
create trigger marketplace_order_require_shipping_confirmation
before update of order_status on public.marketplace_orders
for each row execute function private.require_shipping_terms_confirmation();
