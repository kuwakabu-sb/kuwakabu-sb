create or replace function public.admin_reply_fee_payment_request(
  p_request_id uuid,
  p_reply text,
  p_status text default 'replied'
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if ((select auth.jwt())->'app_metadata'->>'role') is distinct from 'admin' then
    raise exception '管理者権限が必要です。';
  end if;
  if p_reply is null or length(trim(p_reply)) < 1 or length(p_reply) > 2000 then
    raise exception '返信は1〜2000文字で入力してください。';
  end if;
  if p_status not in ('replied','closed') then
    raise exception '不正な状態です。';
  end if;
  update public.platform_fee_payment_requests
  set admin_reply = trim(p_reply), status = p_status,
      updated_at = now(), replied_at = now()
  where id = p_request_id;
  if not found then raise exception '支払い問い合わせが見つかりません。'; end if;
end;
$function$;

revoke all on function public.admin_reply_fee_payment_request(uuid,text,text) from public, anon;
grant execute on function public.admin_reply_fee_payment_request(uuid,text,text) to authenticated;
