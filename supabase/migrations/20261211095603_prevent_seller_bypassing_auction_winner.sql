create or replace function private.prevent_manual_sale_during_winning_auction()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_winner uuid;
begin
 if old.status='approved' and new.status='sold' then
  select winner_id into v_winner from public.listing_auctions where listing_id=old.id and status='ended' and winner_id is not null order by ended_at desc limit 1;
  if v_winner is not null and not exists(select 1 from public.marketplace_orders o where o.listing_id=old.id and o.buyer_id=v_winner and o.order_status='completed') then
   raise exception '落札済み商品は落札者との取引完了後にのみ販売済みにできます。' using errcode='23514';
  end if;
 end if;
 return new;
end $$;
drop trigger if exists prevent_manual_sale_during_winning_auction on public.listings;
create trigger prevent_manual_sale_during_winning_auction before update of status on public.listings for each row execute function private.prevent_manual_sale_during_winning_auction();
revoke all on function private.prevent_manual_sale_during_winning_auction() from public,anon,authenticated;