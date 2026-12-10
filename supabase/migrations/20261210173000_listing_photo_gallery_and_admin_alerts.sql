alter table public.listings add column if not exists photo_urls text[] not null default '{}';

create or replace function private.notify_admin_for_unusual_listing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status = 'pending_review'
     and not exists (
       select 1 from public.admin_alerts
       where listing_id = new.id
     ) then
    insert into public.admin_alerts (listing_id, alert_type, message)
    values (
      new.id,
      'unusual_listing_price',
      '価格確認が必要な出品です：「' || new.title || '」 / 入力価格：' ||
      coalesce(new.price::text, '未設定') || '円。自動公開を保留しました。'
    );
  end if;
  return new;
end;
$function$;

revoke all on function private.notify_admin_for_unusual_listing() from public, anon, authenticated;
drop trigger if exists listings_notify_admin_unusual_price on public.listings;
create trigger listings_notify_admin_unusual_price
after insert on public.listings
for each row execute function private.notify_admin_for_unusual_listing();
