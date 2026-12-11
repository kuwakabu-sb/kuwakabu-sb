alter table public.marketplace_orders
  drop constraint if exists marketplace_orders_fee_rate_basis_points_check;
alter table public.marketplace_orders
  add constraint marketplace_orders_fee_rate_basis_points_check
  check (fee_rate_basis_points = any (array[0,300]));

alter table public.platform_fee_ledger
  drop constraint if exists platform_fee_ledger_rate_basis_points_check;
alter table public.platform_fee_ledger
  add constraint platform_fee_ledger_rate_basis_points_check
  check (rate_basis_points = 300);
alter table public.platform_fee_ledger
  alter column rate_basis_points set default 300;

do $migration$
declare
  v_def text;
begin
  v_def := pg_get_functiondef('public.accept_current_terms(text)'::regprocedure);
  v_def := replace(v_def, '2026-12-11-5pct', '2026-12-11-3pct');
  execute v_def;

  v_def := pg_get_functiondef('public.get_current_platform_fee_policy()'::regprocedure);
  v_def := replace(v_def, '2026-12-11-5pct', '2026-12-11-3pct');
  execute v_def;

  v_def := pg_get_functiondef('private.record_marketplace_sale_fee()'::regprocedure);
  v_def := replace(v_def, '2026-12-11-5pct', '2026-12-11-3pct');
  v_def := replace(v_def, '運営手数料5％', '運営手数料3％');
  execute v_def;

  v_def := pg_get_functiondef('public.record_exchange_difference_fee()'::regprocedure);
  v_def := replace(v_def, '2026-12-11-5pct', '2026-12-11-3pct');
  v_def := replace(v_def, '運営手数料5％', '運営手数料3％');
  execute v_def;
end;
$migration$;
