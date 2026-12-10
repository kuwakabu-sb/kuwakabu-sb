create or replace function private.block_new_activity_for_unpaid_fees()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_actor_id uuid := auth.uid();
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
    raise exception
      '【重要】未精算の運営手数料があります。未精算額のお支払いと運営による入金確認が完了するまで、新しい出品申請・交換申請は受け付けられません。マイページで金額と記録を確認してください。支払先が不明な場合は、送金せず運営へ確認してください。'
      using errcode = '42501';
  end if;

  return new;
end;
$function$;
