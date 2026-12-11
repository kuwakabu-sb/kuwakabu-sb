create or replace function private.block_new_activity_for_unpaid_fees()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid := auth.uid();
  v_blocked_user_id uuid;
begin
  if v_actor_id is null then
    return new;
  end if;

  if ((select auth.jwt())->'app_metadata'->>'role') = 'admin' then
    return new;
  end if;

  if tg_table_name = 'listings' then
    if new.seller_id is distinct from v_actor_id then
      return new;
    end if;
    if new.status not in ('approved', 'pending_review') then
      return new;
    end if;
    if tg_op = 'UPDATE' and old.status is not distinct from new.status then
      return new;
    end if;
    v_blocked_user_id := new.seller_id;

  elsif tg_table_name = 'exchange_requests' then
    if new.requester_id is distinct from v_actor_id then
      return new;
    end if;

    select candidate.user_id
      into v_blocked_user_id
    from (
      values (new.requester_id), (new.owner_id)
    ) as candidate(user_id)
    where exists (
      select 1
      from public.platform_fee_ledger pfl
      where pfl.payer_id = candidate.user_id
        and pfl.status = 'due'
    )
    limit 1;

  elsif tg_table_name = 'marketplace_orders' then
    if new.seller_id is null then
      return new;
    end if;
    v_blocked_user_id := new.seller_id;

  else
    return new;
  end if;

  if v_blocked_user_id is not null and exists (
    select 1
    from public.platform_fee_ledger pfl
    where pfl.payer_id = v_blocked_user_id
      and pfl.status = 'due'
  ) then
    raise exception
      '【重要】未精算の運営手数料があります。未精算額のお支払いと運営による入金確認が完了するまで、新しい出品・購入申請・交換申請を受け付けられません。マイページで金額と記録を確認してください。支払先が不明な場合は、送金せず運営へ確認してください。'
      using errcode = '42501';
  end if;

  return new;
end;
$function$;

drop trigger if exists block_marketplace_order_for_unpaid_seller_fees
  on public.marketplace_orders;
create trigger block_marketplace_order_for_unpaid_seller_fees
before insert on public.marketplace_orders
for each row execute function private.block_new_activity_for_unpaid_fees();

comment on function private.block_new_activity_for_unpaid_fees() is
  'Blocks new listings and transaction requests for users with unpaid platform fees; marketplace order insertion is checked against the seller fee balance.';
