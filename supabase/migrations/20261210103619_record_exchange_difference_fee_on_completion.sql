-- Record the 3% platform fee on a completed exchange with a cash difference.
-- The party paying the difference is the fee payer. Pure item-for-item exchanges
-- have no cash difference and therefore create no fee ledger entry.

create or replace function public.record_exchange_difference_fee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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

    insert into public.platform_fee_ledger (
      exchange_request_id,
      payer_id,
      fee_kind,
      base_amount,
      rate_basis_points,
      fee_amount,
      status
    ) values (
      new.id,
      v_payer_id,
      'exchange_difference',
      v_cash_difference,
      300,
      round((v_cash_difference::numeric * 300) / 10000.0)::integer,
      'due'
    )
    on conflict (exchange_request_id) where exchange_request_id is not null
    do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.record_exchange_difference_fee() from public, anon, authenticated;

drop trigger if exists record_exchange_difference_fee_on_completion on public.exchange_requests;
create trigger record_exchange_difference_fee_on_completion
after update of status on public.exchange_requests
for each row
execute function public.record_exchange_difference_fee();
