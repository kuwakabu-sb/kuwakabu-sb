-- Future fee ledger entries use the configured 5% rate (500 basis points).
-- Fees remain paused until the operator has a compliant payout arrangement.
alter table public.platform_fee_ledger
  drop constraint if exists platform_fee_ledger_rate_basis_points_check;

alter table public.platform_fee_ledger
  add constraint platform_fee_ledger_rate_basis_points_check
  check (rate_basis_points = 500);
