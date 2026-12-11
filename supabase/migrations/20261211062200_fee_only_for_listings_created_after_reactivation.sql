-- Fees only apply to listings created on/after the fee reactivation timestamp.
alter table private.platform_fee_settings
  add column if not exists fee_effective_after timestamptz;

create or replace function private.record_marketplace_sale_fee()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_paused boolean; v_rate integer; v_effective_after timestamptz;
  v_listing_created_at timestamptz; v_fee integer;
begin
  if new.order_status = 'completed' and old.order_status is distinct from 'completed' then
    if new.payment_status not in ('confirmed','cod_collected') then
      raise exception '支払い確認前の注文は完了できません。' using errcode = '23514';
    end if;
    select fees_paused, fee_rate_basis_points, fee_effective_after
      into v_paused, v_rate, v_effective_after
      from private.platform_fee_settings where singleton = true;
    if not found then raise exception '運営手数料設定がありません。' using errcode = '55000'; end if;
    select created_at into v_listing_created_at from public.listings where id = new.listing_id;
    if v_listing_created_at is null then raise exception '出品情報を確認できません。' using errcode = '23503'; end if;
    if v_paused or v_effective_after is null or v_listing_created_at < v_effective_after then
      new.fee_rate_basis_points := 0; new.fee_amount := 0; new.seller_net_amount := new.item_price;
    else
      if not exists (select 1 from public.terms_acceptances ta
        where ta.user_id = new.seller_id and ta.terms_version = '2026-12-11-5pct') then
        raise exception '出品者は運営手数料5％の利用規約を確認して同意してから取引を完了してください。' using errcode = '23514';
      end if;
      v_fee := round(new.item_price::numeric * v_rate / 10000)::integer;
      new.fee_rate_basis_points := v_rate; new.fee_amount := v_fee;
      new.seller_net_amount := new.item_price - v_fee;
      insert into public.platform_fee_ledger
        (order_id,payer_id,fee_kind,base_amount,rate_basis_points,fee_amount,status)
      values (new.id,new.seller_id,'sale',new.item_price,v_rate,v_fee,'due')
      on conflict do nothing;
    end if;
  end if;
  return new;
end;
$function$;

create or replace function public.record_exchange_difference_fee()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_paused boolean; v_rate integer; v_effective_after timestamptz;
  v_base integer; v_payer uuid; v_fee integer;
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    select fees_paused, fee_rate_basis_points, fee_effective_after
      into v_paused, v_rate, v_effective_after
      from private.platform_fee_settings where singleton = true;
    if not found then raise exception '運営手数料設定がありません。' using errcode = '55000'; end if;
    if v_paused or v_effective_after is null then return new; end if;
    if not exists (select 1 from public.listings l
      where l.id = new.listing_id and l.created_at >= v_effective_after) then return new; end if;
    if new.offered_listing_id is not null and not exists (select 1 from public.listings l
      where l.id = new.offered_listing_id and l.created_at >= v_effective_after) then return new; end if;
    if coalesce(new.cash_from_requester,0) > 0 and coalesce(new.cash_from_owner,0) > 0 then
      raise exception '交換の現金差額は片方の方向のみ設定できます。' using errcode = '23514';
    end if;
    if coalesce(new.cash_from_requester,0) > 0 then
      v_base := new.cash_from_requester; v_payer := new.requester_id;
    elsif coalesce(new.cash_from_owner,0) > 0 then
      v_base := new.cash_from_owner; v_payer := new.owner_id;
    else return new;
    end if;
    if not exists (select 1 from public.terms_acceptances ta
      where ta.user_id = v_payer and ta.terms_version = '2026-12-11-5pct') then
      raise exception '現金差額の支払者は運営手数料5％の利用規約を確認して同意してから交換を完了してください。' using errcode = '23514';
    end if;
    v_fee := round(v_base::numeric * v_rate / 10000)::integer;
    insert into public.platform_fee_ledger
      (exchange_request_id,payer_id,fee_kind,base_amount,rate_basis_points,fee_amount,status)
    values (new.id,v_payer,'exchange_difference',v_base,v_rate,v_fee,'due')
    on conflict do nothing;
  end if;
  return new;
end;
$function$;
