drop trigger if exists block_listing_submission_for_unpaid_fees on public.listings;
drop trigger if exists block_exchange_request_for_unpaid_fees on public.exchange_requests;
drop trigger if exists block_marketplace_order_for_unpaid_seller_fees on public.marketplace_orders;

create or replace function private.record_marketplace_sale_fee()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  if new.order_status = 'completed' and old.order_status is distinct from 'completed' then
    if new.payment_status not in ('confirmed','cod_collected') then
      raise exception '支払い確認前の注文は完了できません。' using errcode = '23514';
    end if;
    update public.listings set status = 'sold', updated_at = pg_catalog.now()
    where id = new.listing_id and status = 'approved';
    if not found then raise exception 'この出品は現在販売完了にできない状態です。' using errcode = '23514'; end if;
  end if;
  return new;
end;
$function$;

create or replace function public.record_exchange_difference_fee()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  return new;
end;
$function$;

create or replace function private.record_required_terms_acceptance()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare v_version text := coalesce(new.raw_user_meta_data->>'accepted_terms_version', '');
begin
  if v_version <> '2026-12-11-0pct' then
    raise exception '会員登録には最新の利用規約への同意が必要です。' using errcode = '23514';
  end if;
  insert into public.terms_acceptances (user_id, terms_version)
  values (new.id, v_version) on conflict (user_id, terms_version) do nothing;
  return new;
end;
$function$;

create or replace function public.accept_current_terms(p_terms_version text)
returns void language plpgsql security definer set search_path = ''
as $function$
declare v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'ログインが必要です。' using errcode = '28000'; end if;
  if p_terms_version <> '2026-12-11-0pct' then
    raise exception '利用規約のバージョンが一致しません。最新の規約を確認してください。' using errcode = '22023';
  end if;
  insert into public.terms_acceptances (user_id, terms_version)
  values (v_user_id, p_terms_version) on conflict (user_id, terms_version) do nothing;
end;
$function$;
