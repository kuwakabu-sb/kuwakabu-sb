alter table public.marketplace_orders
  add column if not exists shipping_terms_confirmed_at timestamptz;

create or replace function private.reset_shipping_terms_confirmation()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.shipping_amount is distinct from old.shipping_amount
     or new.shipping_payer is distinct from old.shipping_payer then
    new.shipping_terms_confirmed_at := null;
  end if;
  return new;
end;
$function$;
revoke all on function private.reset_shipping_terms_confirmation() from public, anon, authenticated;

drop trigger if exists reset_shipping_terms_confirmation
  on public.marketplace_orders;
create trigger reset_shipping_terms_confirmation
before update of shipping_amount, shipping_payer
on public.marketplace_orders
for each row
execute function private.reset_shipping_terms_confirmation();

create or replace function private.require_shipping_terms_confirmation()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.order_status = 'shipped'
     and old.order_status is distinct from 'shipped'
     and new.shipping_terms_confirmed_at is null then
    raise exception '購入者が送料条件を確認するまで発送できません。'
      using errcode = '23514';
  end if;
  return new;
end;
$function$;
revoke all on function private.require_shipping_terms_confirmation() from public, anon, authenticated;

drop trigger if exists require_shipping_terms_confirmation
  on public.marketplace_orders;
create trigger require_shipping_terms_confirmation
before update of order_status
on public.marketplace_orders
for each row
execute function private.require_shipping_terms_confirmation();

create or replace function public.confirm_marketplace_order_shipping(
  p_order_id uuid,
  p_expected_shipping_amount integer,
  p_expected_shipping_payer text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_order public.marketplace_orders%rowtype;
begin
  if v_user_id is null then
    raise exception 'ログインが必要です。' using errcode = '42501';
  end if;

  select * into v_order
  from public.marketplace_orders
  where id = p_order_id
  for update;

  if not found or v_order.buyer_id <> v_user_id then
    raise exception '購入者本人のみ送料条件を確認できます。' using errcode = '42501';
  end if;

  if v_order.order_status <> 'accepted'
     or v_order.shipping_payer not in ('buyer','seller') then
    raise exception '出品者が送料条件を設定した後に確認できます。' using errcode = '23514';
  end if;

  if v_order.shipping_amount is distinct from p_expected_shipping_amount
     or v_order.shipping_payer is distinct from p_expected_shipping_payer then
    raise exception '送料条件が変更されています。画面を再読み込みして確認してください。'
      using errcode = '40001';
  end if;

  if v_order.shipping_terms_confirmed_at is not null then
    raise exception '送料条件はすでに確認済みです。' using errcode = '23514';
  end if;

  update public.marketplace_orders
  set shipping_terms_confirmed_at = now(),
      updated_at = now()
  where id = p_order_id;

  insert into public.marketplace_order_events (
    order_id, actor_id, event_type, note
  ) values (
    p_order_id, v_user_id, 'buyer_confirmed_shipping_terms',
    '送料：' || v_order.shipping_amount::text || '円 / 負担者：' || v_order.shipping_payer
  );
end;
$function$;

revoke all on function public.confirm_marketplace_order_shipping(uuid,integer,text) from public, anon;
grant execute on function public.confirm_marketplace_order_shipping(uuid,integer,text) to authenticated;
