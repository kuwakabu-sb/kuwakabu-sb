create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create or replace function private.process_listing_auctions()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_auction public.listing_auctions%rowtype;
  v_winner uuid;
  v_amount integer;
  v_closed integer := 0;
begin
  update public.listing_auctions
     set status = 'active',
         updated_at = pg_catalog.now()
   where status = 'scheduled'
     and starts_at <= pg_catalog.now()
     and ends_at > pg_catalog.now();

  for v_auction in
    select *
      from public.listing_auctions
     where status in ('scheduled','active')
       and ends_at <= pg_catalog.now()
     order by ends_at, id
     for update skip locked
  loop
    select b.bidder_id, b.amount
      into v_winner, v_amount
      from public.auction_bids b
     where b.auction_id = v_auction.id
       and b.status = 'active'
     order by b.amount desc, b.created_at asc
     limit 1;

    update public.listing_auctions
       set status = 'ended',
           winner_id = v_winner,
           winner_exists = (v_winner is not null),
           current_price = coalesce(v_amount, start_price),
           ended_at = pg_catalog.now(),
           updated_at = pg_catalog.now()
     where id = v_auction.id
       and status in ('scheduled','active');

    if found then
      if v_winner is not null then
        update public.listings
           set price = v_amount,
               updated_at = pg_catalog.now()
         where id = v_auction.listing_id
           and status = 'approved';
      end if;

      insert into public.auction_events
        (auction_id, actor_id, event_type, amount, note)
      values
        (v_auction.id, null, 'auction_ended',
         coalesce(v_amount, v_auction.start_price),
         case when v_winner is null then '入札なしで自動終了'
              else '最高額入札者を確定し自動終了' end);
      v_closed := v_closed + 1;
    end if;
  end loop;

  return v_closed;
end;
$function$;

revoke all on function private.process_listing_auctions() from public, anon, authenticated;
select cron.schedule(
  'kuwakabu-process-listing-auctions',
  '* * * * *',
  'select private.process_listing_auctions();'
);
