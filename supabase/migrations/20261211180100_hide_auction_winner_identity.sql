-- Avoid exposing the winner's user UUID through the public auction row.
alter table public.listing_auctions add column if not exists winner_exists boolean not null default false;
revoke select on public.listing_auctions from anon,authenticated;
grant select (id,listing_id,seller_id,start_price,current_price,min_increment,starts_at,ends_at,status,winner_exists,ended_at,created_at,updated_at) on public.listing_auctions to anon,authenticated;
drop function if exists public.close_listing_auction(uuid);
create function public.close_listing_auction(p_auction_id uuid)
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
 insert into public.auction_events(auction_id,actor_id,event_type,amount,note) values(p_auction_id,v_uid,'auction_ended',coalesce(v_amount,v_a.start_price),case when v_winner is null then '入札なしで終了' else '最高額入札者が決定' end);
 return v_winner is not null;
end $$;
revoke all on function public.close_listing_auction(uuid) from public,anon;
grant execute on function public.close_listing_auction(uuid) to authenticated;