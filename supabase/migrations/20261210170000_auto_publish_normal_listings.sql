-- Route normal listings directly to the public marketplace.
-- Listings with unusual prices remain pending and are raised to admin_alerts.
create or replace function private.route_listing_for_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  median_price numeric;
  comparable_count integer;
begin
  if (select auth.uid()) is null or (select auth.uid()) <> new.seller_id then
    raise exception 'Authenticated listing owner required.';
  end if;

  -- Always choose publication status on the server.
  new.status := 'approved';

  if new.price is not null then
    if new.price >= 500000 then
      new.status := 'pending_review';
    else
      select percentile_cont(0.5) within group (order by price), count(*)
        into median_price, comparable_count
        from public.listings
        where category = new.category
          and status = 'approved'
          and price is not null
          and id <> new.id;

      if median_price is not null and comparable_count >= 5
         and (new.price >= median_price * 5 or new.price <= median_price / 5) then
        new.status := 'pending_review';
      end if;
    end if;
  end if;

  return new;
end;
$function$;

revoke all on function private.route_listing_for_review() from public, anon, authenticated;

drop trigger if exists listings_route_publication on public.listings;
create trigger listings_route_publication
before insert on public.listings
for each row execute function private.route_listing_for_review();

drop policy if exists "Authenticated users can submit listings" on public.listings;
create policy "Authenticated users can submit listings"
on public.listings
for insert to authenticated
with check (
  (select auth.uid()) = seller_id
  and status in ('approved', 'pending_review')
);
