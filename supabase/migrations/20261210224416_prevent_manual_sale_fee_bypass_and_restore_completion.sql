-- Ensure sale completion closes the listing and records the 3% fee atomically.
-- Run after the order row has transitioned to completed so the listing guard can
-- distinguish an order-driven completion from a manual seller status change.
create or replace function private.record_marketplace_sale_fee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.order_status = 'completed' and old.order_status is distinct from 'completed' then
    if new.payment_status not in ('confirmed','cod_collected') then
      raise exception '支払い確認前の注文は完了できません。' using errcode = '23514';
    end if;

    if not exists (
      select 1 from public.terms_acceptances ta
      where ta.user_id = new.seller_id
        and ta.terms_version = '2026-12-11'
    ) then
      raise exception '出品者は最新の利用規約（運営手数料3％）を確認して同意してから取引を完了してください。'
        using errcode = '23514';
    end if;

    update public.listings
      set status = 'sold', updated_at = pg_catalog.now()
      where id = new.listing_id and status = 'approved';
    if not found then
      raise exception 'この出品は現在販売完了にできない状態です。' using errcode = '23514';
    end if;

    insert into public.platform_fee_ledger (
      order_id, exchange_request_id, payer_id, fee_kind,
      base_amount, rate_basis_points, fee_amount, status
    ) values (
      new.id, null, new.seller_id, 'sale',
      new.item_price, 300,
      round(new.item_price * 300 / 10000.0)::integer,
      'due'
    )
    on conflict (order_id) where order_id is not null do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists marketplace_order_record_fee on public.marketplace_orders;
create trigger marketplace_order_record_fee
after update of order_status on public.marketplace_orders
for each row execute function private.record_marketplace_sale_fee();

-- A seller cannot manually mark an approved listing as sold. Sales must go
-- through the order completion flow, which atomically records the fee.
drop policy if exists "Owners and admins can update listings" on public.listings;
create policy "Owners and admins can update listings"
on public.listings
for update
to authenticated
using (
  (
    (select auth.uid()) = seller_id
    and status in ('pending_review', 'approved', 'rejected')
  )
  or (
    ((select auth.jwt())->'app_metadata'->>'role') = 'admin'
    and status = 'pending_review'
  )
)
with check (
  (
    (select auth.uid()) = seller_id
    and status in ('pending_review', 'approved')
  )
  or (
    ((select auth.jwt())->'app_metadata'->>'role') = 'admin'
    and status in ('approved', 'rejected')
  )
);
