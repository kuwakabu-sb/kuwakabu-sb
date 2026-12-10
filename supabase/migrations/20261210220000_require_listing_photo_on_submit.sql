-- Enforce the required-photo rule in the database as well as the UI.
-- This prevents direct API requests from creating or republishing photo-less listings.
create or replace function private.require_listing_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if nullif(btrim(coalesce(new.photo_url, '')), '') is null
     and not exists (
       select 1
       from unnest(coalesce(new.photo_urls, array[]::text[])) as photo_url
       where nullif(btrim(photo_url), '') is not null
     ) then
    raise exception '商品写真を1枚以上登録してください。';
  end if;

  return new;
end;
$function$;

revoke all on function private.require_listing_photo() from public, anon, authenticated;

drop trigger if exists listings_require_photo on public.listings;
create trigger listings_require_photo
before insert or update of photo_url, photo_urls on public.listings
for each row
execute function private.require_listing_photo();
