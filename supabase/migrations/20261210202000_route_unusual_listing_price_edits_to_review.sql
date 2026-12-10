create or replace function private.route_unusual_listing_price_edits()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  median_price numeric;
  comparable_count integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Authenticated request required.';
  end if;
  if (select auth.jwt())->'app_metadata'->>'role' = 'admin' then
    return new;
  end if;
  if old.seller_id = (select auth.uid()) and old.status = 'approved' and new.price is not null then
    if new.price >= 500000 then
      new.status := 'pending_review';
    else
      select percentile_cont(0.5) within group (order by price), count(*)
        into median_price, comparable_count
        from public.listings
        where category = new.category and status = 'approved'
          and price is not null and id <> new.id;
      if median_price is not null and comparable_count >= 5
         and (new.price >= median_price * 5 or new.price <= median_price / 5) then
        new.status := 'pending_review';
      end if;
    end if;
  end if;
  return new;
end;
$function$;
drop trigger if exists listings_route_unusual_price_edits on public.listings;
create trigger listings_route_unusual_price_edits
before update of price, category on public.listings
for each row execute function private.route_unusual_listing_price_edits();
