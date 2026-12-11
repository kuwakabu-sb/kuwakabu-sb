-- Keep the paused fee rate (0 bps) and configured future rate (500 bps) valid.
-- The previous CHECK only allowed 300 bps, which blocked paused orders from completing.
alter table public.marketplace_orders
  drop constraint if exists marketplace_orders_fee_rate_basis_points_check;

alter table public.marketplace_orders
  add constraint marketplace_orders_fee_rate_basis_points_check
  check (fee_rate_basis_points in (0, 500));

-- The same guard had accidentally been installed twice.
drop trigger if exists require_shipping_terms_confirmation
  on public.marketplace_orders;
