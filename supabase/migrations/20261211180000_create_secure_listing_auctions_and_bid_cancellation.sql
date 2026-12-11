-- KUWAKABU SB auction schema and guarded RPCs. All bid mutations are server-side.
create table if not exists public.listing_auctions (
 id uuid primary key default gen_random_uuid(), listing_id uuid not null unique references public.listings(id) on delete restrict,
 seller_id uuid not null references auth.users(id) on delete restrict,
 start_price integer not null check(start_price between 1 and 99999999), current_price integer not null check(current_price between 1 and 99999999),
 min_increment integer not null default 100 check(min_increment between 1 and 9999999),
 starts_at timestamptz not null, ends_at timestamptz not null,
 status text not null default 'scheduled' check(status in ('scheduled','active','ended','cancelled')),
 winner_id uuid references auth.users(id) on delete set null, ended_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check(ends_at>starts_at)
);
create index if not exists listing_auctions_status_ends_idx on public.listing_auctions(status,ends_at);
create index if not exists listing_auctions_seller_created_idx on public.listing_auctions(seller_id,created_at desc);
create table if not exists public.auction_bids (
 id uuid primary key default gen_random_uuid(), auction_id uuid not null references public.listing_auctions(id) on delete restrict,
 bidder_id uuid not null references auth.users(id) on delete restrict, amount integer not null check(amount between 1 and 99999999),
 status text not null default 'active' check(status in ('active','cancelled')), cancellation_reason text,
 cancelled_by uuid references auth.users(id), cancelled_at timestamptz, created_at timestamptz not null default now()
);
create index if not exists auction_bids_highest_active_idx on public.auction_bids(auction_id,amount desc,created_at asc) where status='active';
create index if not exists auction_bids_bidder_created_idx on public.auction_bids(bidder_id,created_at desc);
create table if not exists public.auction_events (
 id uuid primary key default gen_random_uuid(), auction_id uuid not null references public.listing_auctions(id) on delete restrict,
 bid_id uuid references public.auction_bids(id) on delete restrict, actor_id uuid references auth.users(id) on delete set null,
 event_type text not null check(event_type in ('auction_created','bid_placed','seller_cancelled_bid','auction_ended','auction_cancelled')),
 amount integer, note text, created_at timestamptz not null default now()
);
create index if not exists auction_events_auction_created_idx on public.auction_events(auction_id,created_at desc);
alter table public.listing_auctions enable row level security; alter table public.auction_bids enable row level security; alter table public.auction_events enable row level security;
revoke all on public.listing_auctions,public.auction_bids,public.auction_events from anon,authenticated;
grant select (id,listing_id,seller_id,start_price,current_price,min_increment,starts_at,ends_at,status,ended_at,created_at,updated_at) on public.listing_auctions to anon,authenticated;
drop policy if exists "Public can view auctions for approved listings" on public.listing_auctions;
create policy "Public can view auctions for approved listings" on public.listing_auctions for select to anon,authenticated using(exists(select 1 from public.listings l where l.id=listing_id and l.status='approved'));

create or replace function public.create_listing_auction(p_listing_id uuid,p_start_price integer,p_min_increment integer,p_starts_at timestamptz,p_ends_at timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_listing public.listings%rowtype; v_id uuid;
begin
 if v_uid is null then raise exception 'ログインが必要です。' using errcode='42501'; end if;
 if p_start_price is null or p_start_price<1 or p_start_price>99999999 or p_min_increment is null or p_min_increment<1 or p_min_increment>9999999 then raise exception '開始価格・入札単位を正しく入力してください。' using errcode='22023'; end if;
 if p_starts_at is null or p_ends_at is null or p_starts_at<now() or p_starts_at>now()+interval '30 days' or p_ends_at<=p_starts_at+interval '1 hour' or p_ends_at>p_starts_at+interval '14 days' then raise exception '開始日時は30日以内、開催期間は1時間超〜14日以内にしてください。' using errcode='22023'; end if;
 select * into v_listing from public.listings where id=p_listing_id for update;
 if not found or v_listing.seller_id<>v_uid or v_listing.status<>'approved' or v_listing.listing_type not in ('sale','both') then raise exception '承認済みの自分の販売可能な出品だけオークションにできます。' using errcode='42501'; end if;
 if exists(select 1 from public.listing_auctions where listing_id=p_listing_id and status in ('scheduled','active')) then raise exception 'この商品には開催中または予約中のオークションがあります。' using errcode='23505'; end if;
 if exists(select 1 from public.marketplace_orders where listing_id=p_listing_id and order_status not in ('cancelled','rejected')) then raise exception '注文手続き中の商品はオークションにできません。' using errcode='23514'; end if;
 insert into public.listing_auctions(listing_id,seller_id,start_price,current_price,min_increment,starts_at,ends_at,status) values(p_listing_id,v_uid,p_start_price,p_start_price,p_min_increment,p_starts_at,p_ends_at,case when p_starts_at<=now() then 'active' else 'scheduled' end) returning id into v_id;
 insert into public.auction_events(auction_id,actor_id,event_type,amount,note) values(v_id,v_uid,'auction_created',p_start_price,'オークションを作成'); return v_id;
end $$;
create or replace function public.place_auction_bid(p_auction_id uuid,p_amount integer)
returns void language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_a public.listing_auctions%rowtype; v_min integer;
begin
 if v_uid is null then raise exception 'ログインが必要です。' using errcode='42501'; end if;
 if p_amount is null or p_amount<1 or p_amount>99999999 then raise exception '入札額が正しくありません。' using errcode='22023'; end if;
 select * into v_a from public.listing_auctions where id=p_auction_id for update;
 if not found then raise exception 'オークションが見つかりません。' using errcode='P0002'; end if;
 if v_a.seller_id=v_uid then raise exception '自分のオークションには入札できません。' using errcode='42501'; end if;
 if v_a.status not in ('scheduled','active') or now()<v_a.starts_at or now()>=v_a.ends_at then raise exception '現在は入札できる時間ではありません。' using errcode='23514'; end if;
 if not exists(select 1 from public.listings l where l.id=v_a.listing_id and l.status='approved') then raise exception '商品が公開されていないため入札できません。' using errcode='23514'; end if;
 if exists(select 1 from public.marketplace_orders o where o.listing_id=v_a.listing_id and o.order_status not in ('cancelled','rejected')) then raise exception 'この商品は注文手続き中のため入札できません。' using errcode='23514'; end if;
 v_min:=case when exists(select 1 from public.auction_bids b where b.auction_id=p_auction_id and b.status='active') then v_a.current_price+v_a.min_increment else v_a.start_price end;
 if p_amount<v_min then raise exception '最低入札額は%s円です。',v_min using errcode='22023'; end if;
 insert into public.auction_bids(auction_id,bidder_id,amount) values(p_auction_id,v_uid,p_amount);
 update public.listing_auctions set current_price=p_amount,status='active',updated_at=now() where id=p_auction_id;
 insert into public.auction_events(auction_id,actor_id,event_type,amount,note) values(p_auction_id,v_uid,'bid_placed',p_amount,'入札を受け付けました');
end $$;
create or replace function public.cancel_auction_bid_by_seller(p_bid_id uuid,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_bid public.auction_bids%rowtype; v_a public.listing_auctions%rowtype; v_next integer;
begin
 if v_uid is null then raise exception 'ログインが必要です。' using errcode='42501'; end if;
 if p_reason is null or char_length(btrim(p_reason))<5 or char_length(p_reason)>500 then raise exception '取消理由を5〜500文字で入力してください。' using errcode='22023'; end if;
 select * into v_bid from public.auction_bids where id=p_bid_id for update; if not found then raise exception '入札が見つかりません。' using errcode='P0002'; end if;
 select * into v_a from public.listing_auctions where id=v_bid.auction_id for update;
 if v_a.seller_id<>v_uid then raise exception '出品者本人のみ入札を取り消せます。' using errcode='42501'; end if;
 if v_a.status not in ('scheduled','active') or now()>=v_a.ends_at then raise exception '終了したオークションの入札は取り消せません。' using errcode='23514'; end if;
 if v_bid.status<>'active' then raise exception 'この入札はすでに取り消されています。' using errcode='23514'; end if;
 update public.auction_bids set status='cancelled',cancellation_reason=btrim(p_reason),cancelled_by=v_uid,cancelled_at=now() where id=p_bid_id;
 select max(amount) into v_next from public.auction_bids where auction_id=v_a.id and status='active';
 update public.listing_auctions set current_price=coalesce(v_next,start_price),updated_at=now() where id=v_a.id;
 insert into public.auction_events(auction_id,bid_id,actor_id,event_type,amount,note) values(v_a.id,p_bid_id,v_uid,'seller_cancelled_bid',v_bid.amount,btrim(p_reason));
end $$;
create or replace function public.close_listing_auction(p_auction_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_a public.listing_auctions%rowtype; v_winner uuid; v_amount integer;
begin
 if v_uid is null then raise exception 'ログインが必要です。' using errcode='42501'; end if;
 select * into v_a from public.listing_auctions where id=p_auction_id for update; if not found then raise exception 'オークションが見つかりません。' using errcode='P0002'; end if;
 if now()<v_a.ends_at then raise exception '終了日時前のオークションは終了できません。' using errcode='23514'; end if;
 if v_a.status in ('ended','cancelled') then return v_a.winner_id; end if;
 select bidder_id,amount into v_winner,v_amount from public.auction_bids where auction_id=p_auction_id and status='active' order by amount desc,created_at asc limit 1;
 update public.listing_auctions set status='ended',winner_id=v_winner,current_price=coalesce(v_amount,start_price),ended_at=now(),updated_at=now() where id=p_auction_id;
 insert into public.auction_events(auction_id,actor_id,event_type,amount,note) values(p_auction_id,v_uid,'auction_ended',coalesce(v_amount,v_a.start_price),case when v_winner is null then '入札なしで終了' else '最高額入札者が決定' end); return v_winner;
end $$;
create or replace function public.get_auction_bid_history(p_auction_id uuid)
returns table(bid_id uuid,amount integer,status text,created_at timestamptz,cancellation_reason text)
language plpgsql stable security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_seller uuid;
begin
 select seller_id into v_seller from public.listing_auctions where id=p_auction_id; if not found then raise exception 'オークションが見つかりません。'; end if;
 return query select b.id,b.amount,b.status,b.created_at,case when v_uid=v_seller then b.cancellation_reason else null end from public.auction_bids b where b.auction_id=p_auction_id and (b.status='active' or v_uid=v_seller) order by b.created_at desc;
end $$;
revoke all on function public.create_listing_auction(uuid,integer,integer,timestamptz,timestamptz),public.place_auction_bid(uuid,integer),public.cancel_auction_bid_by_seller(uuid,text),public.close_listing_auction(uuid),public.get_auction_bid_history(uuid) from public,anon;
grant execute on function public.create_listing_auction(uuid,integer,integer,timestamptz,timestamptz),public.place_auction_bid(uuid,integer),public.cancel_auction_bid_by_seller(uuid,text),public.close_listing_auction(uuid),public.get_auction_bid_history(uuid) to authenticated;
