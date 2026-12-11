create or replace function private.prevent_auction_with_active_exchange()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.exchange_requests er where (er.listing_id=new.listing_id or er.offered_listing_id=new.listing_id) and er.status in ('pending','negotiating')) then
  raise exception '交換申請・交渉中の商品はオークションにできません。' using errcode='23514';
 end if;
 return new;
end $$;
drop trigger if exists prevent_auction_with_active_exchange on public.listing_auctions;
create trigger prevent_auction_with_active_exchange before insert on public.listing_auctions for each row execute function private.prevent_auction_with_active_exchange();
create or replace function private.prevent_non_winner_order_after_auction()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_auction public.listing_auctions%rowtype;
begin
 select * into v_auction from public.listing_auctions where listing_id=new.listing_id and status='ended' and winner_id is not null order by ended_at desc limit 1;
 if found and (new.buyer_id<>v_auction.winner_id or new.item_price<>v_auction.current_price) then raise exception '落札者本人のみ、落札価格で注文できます。' using errcode='42501'; end if;
 return new;
end $$;
drop trigger if exists prevent_non_winner_order_after_auction on public.marketplace_orders;
create trigger prevent_non_winner_order_after_auction before insert on public.marketplace_orders for each row execute function private.prevent_non_winner_order_after_auction();
create or replace function public.close_listing_auction(p_auction_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_a public.listing_auctions%rowtype; v_winner uuid; v_amount integer;
begin
 if v_uid is null then raise exception 'ログインが必要です。' using errcode='42501'; end if;
 select * into v_a from public.listing_auctions where id=p_auction_id for update;
 if not found then raise exception 'オークションが見つかりません。' using errcode='P0002'; end if;
 if now()<v_a.ends_at then raise exception '終了日時前のオークションは終了できません。' using errcode='23514'; end if;
 if v_a.status in ('ended','cancelled') then return v_a.winner_exists; end if;
 select bidder_id,amount into v_winner,v_amount from public.auction_bids where auction_id=p_auction_id and status='active' order by amount desc,created_at asc limit 1;
 update public.listing_auctions set status='ended',winner_id=v_winner,winner_exists=(v_winner is not null),current_price=coalesce(v_amount,start_price),ended_at=now(),updated_at=now() where id=p_auction_id;
 if v_winner is not null then update public.listings set price=v_amount,updated_at=now() where id=v_a.listing_id; end if;
 insert into public.auction_events(auction_id,actor_id,event_type,amount,note) values(p_auction_id,v_uid,'auction_ended',coalesce(v_amount,v_a.start_price),case when v_winner is null then '入札なしで終了' else '最高額入札者が決定' end);
 return v_winner is not null;
end $$;
revoke all on function private.prevent_auction_with_active_exchange() from public,anon,authenticated;
revoke all on function private.prevent_non_winner_order_after_auction() from public,anon,authenticated;
revoke all on function public.close_listing_auction(uuid) from public,anon;
grant execute on function public.close_listing_auction(uuid) to authenticated;