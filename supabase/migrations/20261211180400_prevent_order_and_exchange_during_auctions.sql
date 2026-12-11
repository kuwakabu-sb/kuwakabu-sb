create or replace function private.prevent_auction_transaction_conflicts()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_listing_id uuid;
begin
 if tg_table_name='marketplace_orders' then
  v_listing_id:=new.listing_id;
  if exists(select 1 from public.listing_auctions a where a.listing_id=v_listing_id and a.status in ('scheduled','active')) then
   raise exception 'この商品はオークション開催中または開催予定のため、通常注文を作成できません。' using errcode='23514';
  end if;
 elsif tg_table_name='exchange_requests' then
  if exists(select 1 from public.listing_auctions a where a.listing_id in (new.listing_id,new.offered_listing_id) and a.status in ('scheduled','active')) then
   raise exception 'オークション開催中または開催予定の商品は交換申請に利用できません。' using errcode='23514';
  end if;
 end if;
 return new;
end $$;
drop trigger if exists prevent_order_during_auction on public.marketplace_orders;
create trigger prevent_order_during_auction before insert on public.marketplace_orders for each row execute function private.prevent_auction_transaction_conflicts();
drop trigger if exists prevent_exchange_during_auction on public.exchange_requests;
create trigger prevent_exchange_during_auction before insert or update of listing_id,offered_listing_id,status on public.exchange_requests for each row execute function private.prevent_auction_transaction_conflicts();
revoke all on function private.prevent_auction_transaction_conflicts() from public,anon,authenticated;