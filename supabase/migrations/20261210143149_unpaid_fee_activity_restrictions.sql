create or replace function private.block_new_activity_for_unpaid_fees()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_actor_id uuid := auth.uid();
  v_seller_id uuid;
  v_old_status text;
begin
  if v_actor_id is null then
    return new;
  end if;

  if ((select auth.jwt())->'app_metadata'->>'role') = 'admin' then
    return new;
  end if;

  if tg_table_name = 'listings' then
    v_seller_id := new.seller_id;
    if v_seller_id is distinct from v_actor_id then
      return new;
    end if;

    if tg_op = 'UPDATE' then
      v_old_status := old.status;
      if v_old_status is not distinct from new.status then
        return new;
      end if;
    end if;
  elsif tg_table_name = 'exchange_requests' then
    if new.requester_id is distinct from v_actor_id then
      return new;
    end if;
  else
    return new;
  end if;

  if exists (
    select 1
    from public.platform_fee_ledger pfl
    where pfl.payer_id = v_actor_id
      and pfl.status = 'due'
  ) then
    raise exception '未払いの運営手数料があります。お支払い確認後に新しい出品申請・交換申請をご利用いただけます。'
      using errcode = '42501';
  end if;

  return new;
end;
$function$;

revoke all on function private.block_new_activity_for_unpaid_fees() from public, anon, authenticated;

drop trigger if exists block_listing_submission_for_unpaid_fees on public.listings;
create trigger block_listing_submission_for_unpaid_fees
before insert or update of status on public.listings
for each row execute function private.block_new_activity_for_unpaid_fees();

drop trigger if exists block_exchange_request_for_unpaid_fees on public.exchange_requests;
create trigger block_exchange_request_for_unpaid_fees
before insert on public.exchange_requests
for each row execute function private.block_new_activity_for_unpaid_fees();
