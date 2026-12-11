create or replace function public.admin_list_platform_fee_ledger()
returns table (
  id uuid,
  order_id uuid,
  exchange_request_id uuid,
  payer_id uuid,
  payer_email text,
  payer_nickname text,
  fee_kind text,
  base_amount integer,
  rate_basis_points integer,
  fee_amount integer,
  status text,
  created_at timestamptz,
  settled_at timestamptz,
  settlement_reference text,
  settlement_note text,
  payment_reported_at timestamptz,
  payment_report_reference text
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null
     or ((select auth.jwt())->'app_metadata'->>'role') is distinct from 'admin' then
    raise exception '管理者権限が必要です。' using errcode = '42501';
  end if;

  return query
  select
    pfl.id,
    pfl.order_id,
    pfl.exchange_request_id,
    pfl.payer_id,
    u.email::text,
    coalesce(nullif(u.raw_user_meta_data->>'nickname', ''), '会員'),
    pfl.fee_kind,
    pfl.base_amount,
    pfl.rate_basis_points,
    pfl.fee_amount,
    pfl.status,
    pfl.created_at,
    pfl.settled_at,
    pfl.settlement_reference,
    pfl.settlement_note,
    pfl.payment_reported_at,
    pfl.payment_report_reference
  from public.platform_fee_ledger pfl
  left join auth.users u on u.id = pfl.payer_id
  order by pfl.created_at desc;
end;
$function$;

revoke all on function public.admin_list_platform_fee_ledger() from public, anon;
grant execute on function public.admin_list_platform_fee_ledger() to authenticated;
