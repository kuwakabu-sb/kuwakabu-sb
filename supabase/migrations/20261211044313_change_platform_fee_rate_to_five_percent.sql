-- KUWAKABU SB: raise the platform fee from 3% to 5%.
-- Existing ledger rows are intentionally not recalculated; only future
-- completed sales and cash-difference exchanges use the new rate.
-- Members must explicitly accept the revised terms before the applicable
-- transaction can be completed.

create or replace function public.accept_current_terms(p_terms_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'ログインが必要です。' using errcode = '28000';
  end if;
  if p_terms_version <> '2026-12-11-5pct' then
    raise exception '利用規約のバージョンが一致しません。最新の規約を確認してください。' using errcode = '22023';
  end if;
  insert into public.terms_acceptances (user_id, terms_version)
  values (v_user_id, p_terms_version)
  on conflict (user_id, terms_version) do nothing;
end;
$function$;

create or replace function private.record_marketplace_sale_fee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.order_status = 'completed' and old.order_status is distinct from 'completed' then
    if new.payment_status not in ('confirmed','cod_collected') then
      raise exception '支払い確認前の注文は完了できません。' using errcode = '23514';
    end if;

    if not exists (
      select 1 from public.terms_acceptances ta
      where ta.user_id = new.seller_id
        and ta.terms_version = '2026-12-11-5pct'
    ) then
      raise exception '出品者は最新の利用規約（運営手数料5％）を確認して同意してから取引を完了してください。'
        using errcode = '23514';
    end if;

    update public.listings
      set status = 'sold', updated_at = pg_catalog.now()
      where id = new.listing_id and status = 'approved';
    if not found then
      raise exception 'この出品は現在販売完了にできない状態です。' using errcode = '23514';
    end if;

    insert into public.platform_fee_ledger (
      order_id, exchange_request_id, payer_id, fee_kind,
      base_amount, rate_basis_points, fee_amount, status
    ) values (
      new.id, null, new.seller_id, 'sale',
      new.item_price, 500,
      round(new.item_price * 500 / 10000.0)::integer,
      'due'
    )
    on conflict (order_id) where order_id is not null do nothing;
  end if;
  return new;
end;
$function$;

create or replace function public.record_exchange_difference_fee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_cash_difference integer := greatest(new.cash_from_requester, new.cash_from_owner);
  v_payer_id uuid;
begin
  if new.status = 'completed'
     and old.status is distinct from 'completed'
     and v_cash_difference > 0 then
    v_payer_id := case
      when new.cash_from_requester > 0 then new.requester_id
      when new.cash_from_owner > 0 then new.owner_id
      else null
    end;

    if v_payer_id is null then
      raise exception '交換の現金差額負担者を特定できません。';
    end if;
    if not exists (
      select 1 from public.terms_acceptances ta
      where ta.user_id = v_payer_id and ta.terms_version = '2026-12-11-5pct'
    ) then
      raise exception '現金差額の支払者は最新の利用規約（運営手数料5％）を確認して同意してから交換を完了してください。'
        using errcode = '23514';
    end if;

    insert into public.platform_fee_ledger (
      exchange_request_id, payer_id, fee_kind, base_amount,
      rate_basis_points, fee_amount, status
    ) values (
      new.id, v_payer_id, 'exchange_difference', v_cash_difference,
      500, round((v_cash_difference::numeric * 500) / 10000.0)::integer, 'due'
    )
    on conflict (exchange_request_id) where exchange_request_id is not null do nothing;
  end if;
  return new;
end;
$function$;
