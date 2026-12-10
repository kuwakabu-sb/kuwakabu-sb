alter table public.platform_fee_ledger
  add column if not exists settled_by uuid references auth.users(id) on delete set null,
  add column if not exists settlement_reference text,
  add column if not exists settlement_note text;

create or replace function public.admin_settle_platform_fee(
  p_fee_id uuid,
  p_status text,
  p_reference text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_fee public.platform_fee_ledger%rowtype;
  v_reference text := nullif(btrim(coalesce(p_reference, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if ((select auth.jwt())->'app_metadata'->>'role') is distinct from 'admin' then
    raise exception '管理者権限が必要です。' using errcode = '42501';
  end if;

  if p_status not in ('paid', 'waived') then
    raise exception '更新できる状態ではありません。' using errcode = '22023';
  end if;

  if p_status = 'paid' and (v_reference is null or char_length(v_reference) > 120) then
    raise exception '入金確認番号・振込名義などの記録を入力してください。' using errcode = '22023';
  end if;

  if p_status = 'waived' and (v_note is null or char_length(v_note) < 5 or char_length(v_note) > 500) then
    raise exception '免除理由を5〜500文字で入力してください。' using errcode = '22023';
  end if;

  select * into v_fee
    from public.platform_fee_ledger
    where id = p_fee_id
    for update;

  if not found then
    raise exception '手数料記録が見つかりません。' using errcode = 'P0002';
  end if;

  if v_fee.status <> 'due' then
    raise exception 'この手数料はすでに処理されています。' using errcode = '23514';
  end if;

  update public.platform_fee_ledger
    set status = p_status,
        settled_at = now(),
        settled_by = auth.uid(),
        settlement_reference = case when p_status = 'paid' then v_reference else null end,
        settlement_note = case when p_status = 'waived' then v_note else null end
    where id = p_fee_id;
end;
$function$;

revoke all on function public.admin_settle_platform_fee(uuid, text, text, text) from public, anon;
grant execute on function public.admin_settle_platform_fee(uuid, text, text, text) to authenticated;
