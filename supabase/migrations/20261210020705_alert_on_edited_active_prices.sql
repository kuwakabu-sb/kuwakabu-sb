create or replace function private.flag_unusual_listing_price()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  median_price numeric;
  comparable_count integer;
  reason text;
begin
  if (select auth.uid()) is null then
    raise exception 'Authenticated request required.';
  end if;
  if new.status not in ('pending_review','approved') then return new; end if;
  if new.price >= 500000 then
    reason := '商品価格が50万円以上です。価格の妥当性を確認してください。';
  else
    select percentile_cont(0.5) within group (order by price), count(*)
      into median_price, comparable_count
      from public.listings
      where category = new.category and status = 'approved' and id <> new.id;
    if median_price is not null and comparable_count >= 5 then
      if new.price >= median_price * 5 then
        reason := '同カテゴリの掲載価格中央値の5倍以上です。価格の妥当性を確認してください。';
      elsif new.price <= median_price / 5 then
        reason := '同カテゴリの掲載価格中央値の5分の1以下です。入力ミス等がないか確認してください。';
      end if;
    end if;
  end if;
  if reason is not null then
    insert into public.admin_alerts(listing_id, alert_type, message)
    values (new.id, 'unusual_price', reason);
  end if;
  return new;
end;
$$;