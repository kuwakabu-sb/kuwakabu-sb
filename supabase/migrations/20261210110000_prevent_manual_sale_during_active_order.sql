-- Prevent sellers from manually marking a listing as sold while a marketplace order is active.
-- The sale-completion trigger remains allowed because its order row is already completed
-- when it updates the listing status.
create or replace function public.prevent_manual_sale_during_active_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'sold'
     and old.status is distinct from 'sold'
     and exists (
       select 1
       from public.marketplace_orders o
       where o.listing_id = old.id
         and o.order_status not in ('cancelled', 'rejected', 'completed')
     ) then
    raise exception using
      errcode = '23514',
      message = '注文手続き中の商品は手動で売却済みにできません。注文の状態を確認してください。';
  end if;

  return new;
end;
$$;

drop trigger if exists prevent_manual_sale_during_active_order
  on public.listings;

create trigger prevent_manual_sale_during_active_order
before update of status on public.listings
for each row
execute function public.prevent_manual_sale_during_active_order();

revoke all on function public.prevent_manual_sale_during_active_order() from public, anon, authenticated;
