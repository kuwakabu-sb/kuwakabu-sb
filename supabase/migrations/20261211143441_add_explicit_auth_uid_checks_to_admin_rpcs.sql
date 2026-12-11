create or replace function public.admin_reply_fee_payment_request(
  p_request_id uuid,
  p_reply text,
  p_status text default 'replied'::text
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null
     or ((select auth.jwt())->'app_metadata'->>'role') is distinct from 'admin' then
    raise exception '管理者権限が必要です。' using errcode = '42501';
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

create or replace function public.admin_unpublish_reported_listing(
  p_listing_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_status text;
begin
  if auth.uid() is null
     or ((select auth.jwt())->'app_metadata'->>'role') is distinct from 'admin' then
    raise exception '管理者権限が必要です。' using errcode = '42501';
  end if;

  if v_reason is null or char_length(v_reason) < 5 or char_length(v_reason) > 500 then
    raise exception '非公開理由を5〜500文字で入力してください。' using errcode = '22023';
  end if;

  select status into v_status
  from public.listings
  where id = p_listing_id
  for update;

  if not found then
    raise exception '対象商品が見つかりません。' using errcode = 'P0002';
  end if;

  if v_status <> 'approved' then
    raise exception '掲載中の商品だけを非公開にできます。画面を再読み込みしてください。' using errcode = '23514';
  end if;

  update public.listings
  set status = 'rejected',
      review_note = v_reason,
      updated_at = pg_catalog.now()
  where id = p_listing_id and status = 'approved';

  if not found then
    raise exception '商品状態が変更されました。画面を再読み込みしてください。' using errcode = '40001';
  end if;
end;
$function$;
