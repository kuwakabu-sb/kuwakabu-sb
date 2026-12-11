-- Reconcile marketplace fee pause/configuration and idempotent completion hooks.
-- Fees remain paused at 0% until payout arrangements are ready; future rate is 5%.

create schema if not exists private;

create table if not exists private.platform_fee_settings (
  singleton boolean primary key default true check (singleton),
  fees_paused boolean not null default true,
  fee_rate_basis_points integer not null default 500 check (fee_rate_basis_points between 0 and 10000),
  updated_at timestamptz not null default now()
);

insert into private.platform_fee_settings(singleton, fees_paused, fee_rate_basis_points)
values (true, true, 500)
on conflict (singleton) do update
set fees_paused = true, fee_rate_basis_points = 500, updated_at = now();

revoke all on private.platform_fee_settings from public, anon, authenticated;

alter table public.marketplace_orders
  alter column fee_rate_basis_points set default 0;

alter table public.platform_fee_ledger
  alter column rate_basis_points set default 500;

create unique index if not exists platform_fee_ledger_order_once_idx
  on public.platform_fee_ledger(order_id) where order_id is not null;

create unique index if not exists platform_fee_ledger_exchange_once_idx
  on public.platform_fee_ledger(exchange_request_id) where exchange_request_id is not null;

create or replace function private.record_marketplace_sale_fee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_paused boolean;
  v_rate integer;
  v_fee integer;
begin
  if new.order_status = 'completed' and old.order_status is distinct from 'completed' then
    if new.payment_status not in ('confirmed','cod_collected') then
      raise exception '支払い確認前の注文は完了できません。' using errcode = '23514';
    end if;

    update public.listings
      set status = 'sold', updated_at = pg_catalog.now()
      where id = new.listing_id and status = 'approved';
    if not found then
      raise exception 'この出品は現在販売完了にできない状態です。' using errcode = '23514';
    end if;

    select fees_paused, fee_rate_basis_points
      into v_paused, v_rate
      from private.platform_fee_settings
      where singleton = true;

    if not found then
      raise exception '運営手数料設定がありません。' using errcode = '55000';
    end if;

    if v_paused then
      new.fee_rate_basis_points := 0;
      new.fee_amount := 0;
      new.seller_net_amount := new.item_price;
    else
      v_fee := round(new.item_price::numeric * v_rate / 10000)::integer;
      new.fee_rate_basis_points := v_rate;
      new.fee_amount := v_fee;
      new.seller_net_amount := new.item_price - v_fee;

      insert into public.platform_fee_ledger
        (order_id,payer_id,fee_kind,base_amount,rate_basis_points,fee_amount,status)
      values
        (new.id,new.seller_id,'sale',new.item_price,v_rate,v_fee,'due')
      on conflict do nothing;
    end if;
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
  v_paused boolean;
  v_rate integer;
  v_base integer;
  v_payer uuid;
  v_fee integer;
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    select fees_paused, fee_rate_basis_points
      into v_paused, v_rate
      from private.platform_fee_settings
      where singleton = true;

    if not found then
      raise exception '運営手数料設定がありません。' using errcode = '55000';
    end if;

    if v_paused then return new; end if;

    if coalesce(new.cash_from_requester,0) > 0
       and coalesce(new.cash_from_owner,0) > 0 then
      raise exception '交換の現金差額は片方の方向のみ設定できます。' using errcode = '23514';
    end if;

    if coalesce(new.cash_from_requester,0) > 0 then
      v_base := new.cash_from_requester;
      v_payer := new.requester_id;
    elsif coalesce(new.cash_from_owner,0) > 0 then
      v_base := new.cash_from_owner;
      v_payer := new.owner_id;
    else
      return new;
    end if;

    v_fee := round(v_base::numeric * v_rate / 10000)::integer;

    insert into public.platform_fee_ledger
      (exchange_request_id,payer_id,fee_kind,base_amount,rate_basis_points,fee_amount,status)
    values
      (new.id,v_payer,'exchange_difference',v_base,v_rate,v_fee,'due')
    on conflict do nothing;
  end if;
  return new;
end;
$function$;

revoke all on function public.record_exchange_difference_fee() from public, anon, authenticated;
grant execute on function public.record_exchange_difference_fee() to service_role;

drop trigger if exists marketplace_order_record_fee on public.marketplace_orders;
create trigger marketplace_order_record_fee
before update of order_status on public.marketplace_orders
for each row execute function private.record_marketplace_sale_fee();

drop trigger if exists record_exchange_difference_fee_on_completion on public.exchange_requests;
create trigger record_exchange_difference_fee_on_completion
after update of status on public.exchange_requests
for each row execute function public.record_exchange_difference_fee();
