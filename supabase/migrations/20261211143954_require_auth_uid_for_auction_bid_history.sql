create or replace function public.get_auction_bid_history(p_auction_id uuid)
returns table(bid_id uuid, amount integer, status text, created_at timestamptz, cancellation_reason text)
language plpgsql stable security definer set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_seller uuid;
begin
  if v_uid is null then
    raise exception 'ログインが必要です。' using errcode = '42501';
  end if;
  select seller_id into v_seller from public.listing_auctions where id = p_auction_id;
  if not found then raise exception 'オークションが見つかりません。'; end if;
  return query
  select b.id, b.amount, b.status, b.created_at,
         case when v_uid = v_seller then b.cancellation_reason else null end
  from public.auction_bids b
  where b.auction_id = p_auction_id and (b.status = 'active' or v_uid = v_seller)
  order by b.created_at desc;
end;
$function$;
