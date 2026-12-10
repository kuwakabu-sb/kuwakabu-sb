alter table public.platform_fee_ledger
  add column if not exists payment_reported_at timestamptz,
  add column if not exists payment_report_reference text;

alter table public.platform_fee_ledger
  add constraint platform_fee_payment_report_reference_length
  check (payment_report_reference is null or char_length(payment_report_reference) between 3 and 120);

create or replace function public.report_platform_fee_payment(
  p_fee_id uuid,
  p_reference text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_reference text := pg_catalog.btrim(coalesce(p_reference, ''));
begin
  if v_user_id is null then
    raise exception 'ログインが必要です。' using errcode = '28000';
  end if;
  if pg_catalog.char_length(v_reference) < 3 or pg_catalog.char_length(v_reference) > 120 then
    raise exception '送金後に確認できる取引番号・振込名義などを3〜120文字で入力してください。' using errcode = '22023';
  end if;

  update public.platform_fee_ledger
     set payment_reported_at = pg_catalog.now(),
         payment_report_reference = v_reference
   where id = p_fee_id
     and payer_id = v_user_id
     and status = 'due';

  if not found then
    raise exception '対象の未精算手数料が見つからないか、報告できない状態です。' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.report_platform_fee_payment(uuid, text) from public, anon;
grant execute on function public.report_platform_fee_payment(uuid, text) to authenticated;
