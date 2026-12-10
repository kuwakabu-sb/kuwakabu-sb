-- Validate listing photos against the authenticated seller's real Storage objects.
-- This closes the gap where a non-empty arbitrary URL could satisfy the photo requirement.
create or replace function private.require_listing_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  photo_prefix constant text := 'https://wffzugczrennkkruiclp.supabase.co/storage/v1/object/public/listing-photos/';
  photo_urls text[];
  photo_url text;
  object_path text;
begin
  select coalesce(array_agg(distinct btrim(value)), array[]::text[])
    into photo_urls
    from unnest(
      array[coalesce(new.photo_url, '')] || coalesce(new.photo_urls, array[]::text[])
    ) as value
    where nullif(btrim(value), '') is not null;

  if cardinality(photo_urls) < 1 then
    raise exception '商品写真を1枚以上登録してください。';
  end if;

  if cardinality(photo_urls) > 5 then
    raise exception '商品写真は最大5枚まで登録できます。';
  end if;

  foreach photo_url in array photo_urls loop
    if left(photo_url, length(photo_prefix)) <> photo_prefix then
      raise exception '商品写真はクワカブSBの写真アップロード機能から登録してください。';
    end if;

    object_path := substr(photo_url, length(photo_prefix) + 1);

    if object_path = ''
       or position('?' in object_path) > 0
       or position('#' in object_path) > 0
       or (storage.foldername(object_path))[1] <> new.seller_id::text
       or not exists (
         select 1
         from storage.objects o
         where o.bucket_id = 'listing-photos'
           and o.name = object_path
           and (storage.foldername(o.name))[1] = new.seller_id::text
           and coalesce(o.metadata->>'mimetype', '') in ('image/jpeg', 'image/png', 'image/webp')
           and coalesce((o.metadata->>'size')::bigint, 0) between 1 and 5242880
       ) then
      raise exception '登録写真が見つからないか、利用できない写真です。写真を選び直してください。';
    end if;
  end loop;

  return new;
end;
$function$;

revoke all on function private.require_listing_photo() from public, anon, authenticated;
